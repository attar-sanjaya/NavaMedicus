"""NavaMedicus Stage 1B: Train & Validate on All Remaining Non-OCR Datasets.

Covers the remaining non-OCR datasets not in train_and_eval.py:
  1. extensive_disease_symptom (246,945 rows -> deduplicated Top-100 diseases)
  2. symptom2disease + gretel_symptom_to_diagnosis (TF-IDF free-text NLP)
  3. real_ktas_figshare (real Korean ED triage -> Hospitalization & ICU risk)
  4. real_yale_ed_triage (560,486 real Yale ED visits -> Admission risk + NEWS2 check)

Note: ncbi_open_patients (Open-Patients.jsonl) has only {'_id', 'description'}
with no disease/triage labels, so it is excluded from supervised training.

Run in Google Colab:
  Upload this file and run: !python train_remaining_datasets.py
Outputs:
  - eval_remaining_summary.json
  - extensive_top100_weights.json
  - yale_triage_weights.json
"""

import argparse
import gc
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import urllib.request

parser = argparse.ArgumentParser()
parser.add_argument("--skip-ext", action="store_true", help="Skip step 1 if extensive_top100_weights.json already ran")
ARGS, _ = parser.parse_known_args()

# Ensure pyreadr & openpyxl exist in Colab
for pkg in ("pyreadr", "openpyxl"):
    if importlib.util.find_spec(pkg) is None:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", pkg], check=True)

import numpy as np
import pandas as pd
import pyreadr
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, brier_score_loss, f1_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

LOCAL_DATASETS = os.path.join(os.getcwd(), "datasets")
WORK_DIR = os.path.join(os.getcwd(), "navamedicus_extra_data")
os.makedirs(WORK_DIR, exist_ok=True)


def fetch_file(url: str, dest: str) -> str:
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return dest
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    res = subprocess.run(["curl", "-L", "-s", "-o", dest, url], check=False)
    if res.returncode != 0 or not os.path.exists(dest) or os.path.getsize(dest) == 0:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=120) as r, open(dest, "wb") as out:
            out.write(r.read())
    return dest


def resolve_path(local_rel: str, url: str, fallback_rel: str) -> str:
    p_local = os.path.join(LOCAL_DATASETS, local_rel)
    if os.path.exists(p_local) and os.path.getsize(p_local) > 0:
        return p_local
    return fetch_file(url, os.path.join(WORK_DIR, fallback_rel))


def top_k_acc(y_true: np.ndarray, probs: np.ndarray, k: int = 3) -> float:
    topk = np.argsort(probs, axis=1)[:, -k:]
    return float(np.mean([y_true[i] in topk[i] for i in range(len(y_true))]))


def multiclass_brier(y_true: np.ndarray, probs: np.ndarray) -> float:
    oh = np.zeros_like(probs)
    oh[np.arange(len(y_true)), y_true] = 1.0
    return float(np.mean(np.sum((probs - oh) ** 2, axis=1)))


def apply_dropout(X: np.ndarray, rate: float, rng: np.random.Generator) -> np.ndarray:
    if rate <= 0.0:
        return X.copy()
    keep = (rng.random(X.shape) >= rate).astype(X.dtype)
    X_d = X * keep
    empty = (X.sum(axis=1) > 0) & (X_d.sum(axis=1) == 0)
    for idx in np.where(empty)[0]:
        ones = np.where(X[idx] > 0)[0]
        X_d[idx, rng.choice(ones)] = 1.0
    return X_d


def save_summary(data: dict) -> None:
    with open("eval_remaining_summary.json", "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


summary = {}
if os.path.exists("eval_remaining_summary.json"):
    try:
        with open("eval_remaining_summary.json", encoding="utf-8") as f:
            summary = json.load(f)
    except Exception:
        summary = {}

# ---------------------------------------------------------------------------
# 1. extensive_disease_symptom (190.8 MB -> Deduplicated Top-100 Diseases)
# ---------------------------------------------------------------------------
if not ARGS.skip_ext:
    print("=== [1/4] Training extensive_disease_symptom (Deduplicated Top-100) ===")
    ext_path = resolve_path(
        os.path.join("extensive_disease_symptom", "Final_Augmented_dataset_Diseases_and_Symptoms.csv"),
        "https://huggingface.co/datasets/dhivyeshrk/Disease-Symptom-Extensive-Clean/resolve/main/Final_Augmented_dataset_Diseases_and_Symptoms.csv",
        "Final_Augmented_dataset_Diseases_and_Symptoms.csv",
    )

    df_ext = pd.read_csv(ext_path)
    raw_ext_rows = len(df_ext)
    df_ext["diseases"] = df_ext["diseases"].astype(str).str.strip()
    df_ext_dedup = df_ext.drop_duplicates().reset_index(drop=True)
    dedup_ext_rows = len(df_ext_dedup)
    del df_ext
    gc.collect()

    top100 = df_ext_dedup["diseases"].value_counts().head(100).index.tolist()
    df_top = df_ext_dedup[df_ext_dedup["diseases"].isin(top100)].reset_index(drop=True)
    del df_ext_dedup
    gc.collect()

    feat_ext = [c for c in df_top.columns if c != "diseases"]
    active_mask = df_top[feat_ext].sum(axis=0) > 0
    feat_ext = [c for c in feat_ext if active_mask[c]]
    classes_ext = sorted(top100)
    c2i = {c: i for i, c in enumerate(classes_ext)}

    X_ext = df_top[feat_ext].values.astype(np.float32)
    y_ext = np.array([c2i[d] for d in df_top["diseases"]], dtype=np.int64)
    del df_top
    gc.collect()

    X_tr, X_te, y_tr, y_te = train_test_split(
        X_ext, y_ext, test_size=0.20, stratify=y_ext, random_state=42
    )

    lr_ext = LogisticRegression(C=1.5, max_iter=400, random_state=42)
    lr_ext.fit(X_tr, y_tr)

    rf_ext = RandomForestClassifier(n_estimators=60, max_depth=16, n_jobs=-1, random_state=42)
    rf_ext.fit(X_tr, y_tr)

    rng = np.random.default_rng(42)
    ext_metrics = {}
    for drop in (0.0, 0.30):
        X_eval = apply_dropout(X_te, drop, rng)
        p_lr = lr_ext.predict_proba(X_eval)
        p_rf = rf_ext.predict_proba(X_eval)
        tag = f"dropout_{int(drop * 100)}pct"
        ext_metrics[tag] = {
            "L2_LogReg": {
                "top1": round(float(accuracy_score(y_te, np.argmax(p_lr, axis=1))), 4),
                "top3": round(top_k_acc(y_te, p_lr, 3), 4),
                "macro_f1": round(float(f1_score(y_te, np.argmax(p_lr, axis=1), average="macro")), 4),
                "brier": round(multiclass_brier(y_te, p_lr), 4),
            },
            "RandomForest_d16": {
                "top1": round(float(accuracy_score(y_te, np.argmax(p_rf, axis=1))), 4),
                "top3": round(top_k_acc(y_te, p_rf, 3), 4),
                "macro_f1": round(float(f1_score(y_te, np.argmax(p_rf, axis=1), average="macro")), 4),
                "brier": round(multiclass_brier(y_te, p_rf), 4),
            },
        }
        print(
            f"Ext Top-100 ({tag}) | LogReg Top1={ext_metrics[tag]['L2_LogReg']['top1']:.3f} "
            f"Top3={ext_metrics[tag]['L2_LogReg']['top3']:.3f} Brier={ext_metrics[tag]['L2_LogReg']['brier']:.3f} | "
            f"RF Top1={ext_metrics[tag]['RandomForest_d16']['top1']:.3f}"
        )

    lr_full = LogisticRegression(C=1.5, max_iter=400, random_state=42).fit(X_ext, y_ext)
    ext_payload = {
        "model_type": "multinomial_logistic_regression_l2",
        "source": "extensive_disease_symptom_top100_dedup",
        "n_unique_rows": int(len(y_ext)),
        "classes": classes_ext,
        "features": feat_ext,
        "W": [[round(float(v), 4) for v in row] for row in lr_full.coef_],
        "b": [round(float(v), 4) for v in lr_full.intercept_],
    }
    with open("extensive_top100_weights.json", "w", encoding="utf-8") as f:
        json.dump(ext_payload, f, separators=(",", ":"))
    ext_kb = os.path.getsize("extensive_top100_weights.json") / 1024.0
    print(f"Exported extensive_top100_weights.json: {ext_kb:.2f} KB ({len(classes_ext)} diseases, {len(feat_ext)} symptoms)")

    summary["extensive_disease_symptom"] = {
        "raw_rows": int(raw_ext_rows),
        "dedup_rows_all_773": int(dedup_ext_rows),
        "top100_dedup_rows": int(len(y_ext)),
        "n_active_symptoms": int(len(feat_ext)),
        "weights_size_kb": round(ext_kb, 2),
        "metrics": ext_metrics,
    }
    save_summary(summary)
    del X_ext, y_ext, X_tr, X_te, y_tr, y_te, lr_ext, rf_ext, lr_full
    gc.collect()


# ---------------------------------------------------------------------------
# 2. symptom2disease + gretel_symptom_to_diagnosis (Free-Text NLP Benchmark)
# ---------------------------------------------------------------------------
print("\n=== [2/4] Training Free-Text NLP (Symptom2Disease + Gretel) ===")
s2d_path = resolve_path(
    os.path.join("symptom2disease", "Symptom2Disease.csv"),
    "https://huggingface.co/datasets/NeuronZero/Symptom2Disease/resolve/main/Symptom2Disease.csv",
    "Symptom2Disease.csv",
)
gr_tr_path = resolve_path(
    os.path.join("gretel_symptom_to_diagnosis", "train.jsonl"),
    "https://huggingface.co/datasets/gretelai/symptom_to_diagnosis/resolve/main/train.jsonl",
    "gretel_train.jsonl",
)
gr_te_path = resolve_path(
    os.path.join("gretel_symptom_to_diagnosis", "test.jsonl"),
    "https://huggingface.co/datasets/gretelai/symptom_to_diagnosis/resolve/main/test.jsonl",
    "gretel_test.jsonl",
)

NORM_LABEL = {
    "gastroesophageal reflux disease": "gerd",
    "dimorphic hemorrhoids": "dimorphic hemorrhoids(piles)",
    "peptic ulcer disease": "peptic ulcer disease",
}

def norm_lbl(s: str) -> str:
    k = " ".join(s.strip().lower().split())
    return NORM_LABEL.get(k, k)

df_s2d = pd.read_csv(s2d_path)
s2d_texts = df_s2d["text"].astype(str).tolist()
s2d_labels = [norm_lbl(x) for x in df_s2d["label"].astype(str)]

def read_jsonl(p: str):
    txts, lbls = [], []
    with open(p, encoding="utf-8") as f:
        for line in f:
            row = json.loads(line)
            txts.append(str(row["input_text"]))
            lbls.append(norm_lbl(str(row["output_text"])))
    return txts, lbls

gr_tr_x, gr_tr_y = read_jsonl(gr_tr_path)
gr_te_x, gr_te_y = read_jsonl(gr_te_path)

nlp_classes = sorted(set(s2d_labels + gr_tr_y))
nlp_c2i = {c: i for i, c in enumerate(nlp_classes)}
train_texts = s2d_texts + gr_tr_x
train_y = np.array([nlp_c2i[c] for c in (s2d_labels + gr_tr_y)])
test_mask = [c in nlp_c2i for c in gr_te_y]
test_texts = [t for t, m in zip(gr_te_x, test_mask) if m]
test_y = np.array([nlp_c2i[c] for c, m in zip(gr_te_y, test_mask) if m])

nlp_pipe = Pipeline([
    ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=3000, sublinear_tf=True)),
    ("clf", LogisticRegression(C=3.0, max_iter=500, random_state=42)),
])
nlp_pipe.fit(train_texts, train_y)
nlp_probs = nlp_pipe.predict_proba(test_texts)
nlp_preds = np.argmax(nlp_probs, axis=1)

nlp_res = {
    "train_n": int(len(train_y)),
    "test_n": int(len(test_y)),
    "n_classes": int(len(nlp_classes)),
    "top1_acc": round(float(accuracy_score(test_y, nlp_preds)), 4),
    "top3_acc": round(top_k_acc(test_y, nlp_probs, 3), 4),
    "macro_f1": round(float(f1_score(test_y, nlp_preds, average="macro")), 4),
}
print(
    f"Free-Text TF-IDF+LogReg (train={nlp_res['train_n']}, gretel test={nlp_res['test_n']}): "
    f"Top1={nlp_res['top1_acc']:.3f} | Top3={nlp_res['top3_acc']:.3f} | F1={nlp_res['macro_f1']:.3f}"
)
summary["freetext_symptom2disease_gretel"] = nlp_res
save_summary(summary)


# ---------------------------------------------------------------------------
# 3. real_ktas_figshare (Real Korean ED Triage -> Hospitalization & ICU)
# ---------------------------------------------------------------------------
print("\n=== [3/4] Training & Validating on Real KTAS Korean ED Triage ===")
ktas_path = resolve_path(
    os.path.join("real_ktas_figshare", "Data sharing.xlsx"),
    "https://ndownloader.figshare.com/files/14991224",
    "KTAS_Data_sharing.xlsx",
)

df_ktas = pd.read_excel(ktas_path, sheet_name=0)
df_ktas.columns = [" ".join(str(c).replace("\n", " ").split()) for c in df_ktas.columns]
feat_ktas = ["KTAS Level", "Non-medical problem", "Complaint category", "Sex", "Age", "Mode of arrival"]
df_k = df_ktas[feat_ktas + ["Hospitalization", "ICU admission"]].copy()
for c in df_k.columns:
    df_k[c] = pd.to_numeric(df_k[c], errors="coerce")
df_k = df_k.dropna().reset_index(drop=True)

X_k = df_k[feat_ktas].values.astype(np.float32)
ktas_res = {"n_patients": int(len(df_k))}

for target_col in ("Hospitalization", "ICU admission"):
    y_k = (df_k[target_col].values > 0).astype(int)
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    oof_lr, oof_rf = np.zeros(len(y_k)), np.zeros(len(y_k))
    for tr, va in skf.split(X_k, y_k):
        pipe_lr = Pipeline([
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(max_iter=500, class_weight="balanced", random_state=42)),
        ])
        pipe_lr.fit(X_k[tr], y_k[tr])
        oof_lr[va] = pipe_lr.predict_proba(X_k[va])[:, 1]

        rf_k = RandomForestClassifier(n_estimators=100, max_depth=6, class_weight="balanced", random_state=42)
        rf_k.fit(X_k[tr], y_k[tr])
        oof_rf[va] = rf_k.predict_proba(X_k[va])[:, 1]

    ktas_res[target_col] = {
        "positive_rate": round(float(np.mean(y_k)), 4),
        "LogReg_5fold_auroc": round(float(roc_auc_score(y_k, oof_lr)), 4),
        "RF_5fold_auroc": round(float(roc_auc_score(y_k, oof_rf)), 4),
    }
    print(
        f"KTAS ({len(df_k)} ED visits) -> {target_col:15s} (pos={ktas_res[target_col]['positive_rate']:.2%}) | "
        f"LogReg AUROC={ktas_res[target_col]['LogReg_5fold_auroc']:.3f} | "
        f"RF AUROC={ktas_res[target_col]['RF_5fold_auroc']:.3f}"
    )

summary["real_ktas_figshare"] = ktas_res
save_summary(summary)


# ---------------------------------------------------------------------------
# 4. real_yale_ed_triage (560,486 Real Yale ED Visits -> Hospital Admission)
# ---------------------------------------------------------------------------
print("\n=== [4/4] Training on Real Yale ED Triage (560,486 visits) ===")
yale_path = resolve_path(
    os.path.join("real_yale_ed_triage", "5v_cleandf.RData"),
    "https://github.com/yaleemmlc/admissionprediction/raw/master/Results/5v_cleandf.RData",
    "5v_cleandf.RData",
)

slim_csv = os.path.join(WORK_DIR, "yale_triage_slim.csv")
rscript_bin = shutil.which("Rscript")
if rscript_bin and not os.path.exists(slim_csv):
    # Extract only the ~48 triage columns inside R so Python never expands 972 columns into RAM
    r_code = (
        f'load("{yale_path.replace(os.sep, "/")}"); '
        'nm <- ls()[1]; df <- get(nm); rm(list=nm); gc(); '
        'vitals <- grep("^triage_vital_", names(df), value=TRUE); '
        'ccs <- head(grep("^cc_", names(df), value=TRUE), 40); '
        'demos <- intersect(c("age", "gender"), names(df)); '
        'keep <- c(demos, vitals, ccs, "disposition"); '
        f'write.csv(df[, keep], "{slim_csv.replace(os.sep, "/")}", row.names=FALSE)'
    )
    subprocess.run([rscript_bin, "-e", r_code], check=True)

if os.path.exists(slim_csv) and os.path.getsize(slim_csv) > 0:
    df_y = pd.read_csv(slim_csv)
else:
    rdata = pyreadr.read_r(yale_path)
    df_yale_full = next(iter(rdata.values()))
    del rdata
    gc.collect()
    vital_cols = [c for c in df_yale_full.columns if c.startswith("triage_vital_")]
    demo_cols = [c for c in ("age", "gender") if c in df_yale_full.columns]
    cc_cols = [c for c in df_yale_full.columns if c.startswith("cc_")][:40]
    df_y = df_yale_full[demo_cols + vital_cols + cc_cols + ["disposition"]].copy()
    del df_yale_full
    gc.collect()

n_yale_total = len(df_y)

y_admit = df_y["disposition"].astype(str).str.lower().str.contains("admit").astype(np.int64).values
X_df = df_y.drop(columns=["disposition"])
if "gender" in X_df.columns:
    X_df["gender_male"] = (X_df["gender"].astype(str).str.lower().str.startswith("m")).astype(np.float32)
    X_df = X_df.drop(columns=["gender"])
for c in X_df.columns:
    X_df[c] = pd.to_numeric(X_df[c], errors="coerce")

yale_features = list(X_df.columns)
X_yale = X_df.values.astype(np.float32)
del X_df, df_y
gc.collect()

X_ytr, X_yte, y_ytr, y_yte = train_test_split(
    X_yale, y_admit, test_size=0.20, stratify=y_admit, random_state=42
)

yale_pipe = Pipeline([
    ("imp", SimpleImputer(strategy="median")),
    ("sc", StandardScaler()),
    ("clf", LogisticRegression(C=1.0, max_iter=300, random_state=42)),
])
yale_pipe.fit(X_ytr, y_ytr)
p_yale = yale_pipe.predict_proba(X_yte)[:, 1]
pred_yale = (p_yale >= 0.5).astype(int)

yale_auc = float(roc_auc_score(y_yte, p_yale))
yale_f1 = float(f1_score(y_yte, pred_yale))
yale_brier = float(brier_score_loss(y_yte, p_yale))

# Export compact Yale vital+age admission risk weights
yale_weights = {
    "model_type": "binary_logistic_regression_admission",
    "source": "yale_ed_triage_560k_real_visits",
    "n_train": int(len(y_ytr)),
    "n_test": int(len(y_yte)),
    "features": yale_features,
    "medians": [round(float(v), 4) for v in yale_pipe.named_steps["imp"].statistics_],
    "means": [round(float(v), 4) for v in yale_pipe.named_steps["sc"].mean_],
    "scales": [round(float(v), 4) for v in yale_pipe.named_steps["sc"].scale_],
    "coef": [round(float(v), 5) for v in yale_pipe.named_steps["clf"].coef_[0]],
    "intercept": round(float(yale_pipe.named_steps["clf"].intercept_[0]), 5),
}
with open("yale_triage_weights.json", "w", encoding="utf-8") as f:
    json.dump(yale_weights, f, separators=(",", ":"))
yale_kb = os.path.getsize("yale_triage_weights.json") / 1024.0

print(
    f"Yale ED ({n_yale_total:,} visits, admit_rate={np.mean(y_admit):.2%}): "
    f"AUROC={yale_auc:.4f} | F1={yale_f1:.4f} | Brier={yale_brier:.4f} | weights={yale_kb:.2f} KB"
)

summary["real_yale_ed_triage"] = {
    "n_total_visits": int(n_yale_total),
    "n_features_used": int(len(yale_features)),
    "admission_rate": round(float(np.mean(y_admit)), 4),
    "test_auroc": round(yale_auc, 4),
    "test_f1": round(yale_f1, 4),
    "test_brier": round(yale_brier, 4),
    "weights_size_kb": round(yale_kb, 2),
}

with open("eval_remaining_summary.json", "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2)

print("\nDONE! Download 'eval_remaining_summary.json', 'extensive_top100_weights.json', and 'yale_triage_weights.json'.")
