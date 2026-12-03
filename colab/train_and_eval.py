"""NavaMedicus Stage 1: Training, Calibration, Ablation & Real-Clinical Validation.

Run directly inside Google Colab (paste this file into a cell and click Play)
or locally with `python colab/train_and_eval.py`.

Outputs:
  - model_weights.json  (< 80 KB L2 Multinomial Logistic Regression for offline browser)
  - eval_summary.json   (all benchmark metrics for README & Devpost submission)
"""

import ast
import csv
import gzip
import json
import math
import os
import subprocess
import urllib.request
import zipfile
from collections import Counter

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold

# ---------------------------------------------------------------------------
# 1. Data Acquisition (uses local ./datasets if present, else downloads in Colab)
# ---------------------------------------------------------------------------
LOCAL_DATASETS = os.path.join(os.getcwd(), "datasets")
WORK_DIR = os.path.join(os.getcwd(), "navamedicus_data")
os.makedirs(WORK_DIR, exist_ok=True)


def fetch_file(url: str, dest: str) -> str:
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return dest
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    # curl -L handles Figshare redirects reliably without 403 issues
    res = subprocess.run(["curl", "-L", "-s", "-o", dest, url], check=False)
    if res.returncode != 0 or not os.path.exists(dest) or os.path.getsize(dest) == 0:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=60) as r, open(dest, "wb") as out:
            out.write(r.read())
    return dest


def resolve_path(local_rel: str, url: str, fallback_rel: str) -> str:
    p_local = os.path.join(LOCAL_DATASETS, local_rel)
    if os.path.exists(p_local) and os.path.getsize(p_local) > 0:
        return p_local
    return fetch_file(url, os.path.join(WORK_DIR, fallback_rel))


print("=== [1/4] Preparing verified datasets ===")
itachi_train_path = resolve_path(
    os.path.join("itachi9604_41diseases", "Training.csv"),
    "https://raw.githubusercontent.com/itachi9604/healthcare-chatbot/master/Data/Training.csv",
    "itachi_Training.csv",
)
dengue_path = resolve_path(
    os.path.join("real_dengue_mendeley", "Dengue_clinical_dataset.csv"),
    "https://data.mendeley.com/public-files/datasets/673swz9tb4/files/71e76be0-5970-4254-9dea-9ecf187c8926/file_downloaded",
    "Dengue_clinical_dataset.csv",
)
mimic_zip_path = resolve_path(
    os.path.join("real_mimic_iv_ed_demo", "mimic-iv-ed-demo-2.2.zip"),
    "https://physionet.org/content/mimic-iv-ed-demo/get-zip/2.2/",
    "mimic-iv-ed-demo-2.2.zip",
)

# Optional DDXPlus Figshare zips (~37 MB total, ~3s in Colab)
ddx_meta_url = "https://api.figshare.com/v2/articles/20043374"
ddx_ready = False
try:
    local_ddx_val = os.path.join(LOCAL_DATASETS, "ddxplus", "release_validate_patients.zip")
    local_ddx_test = os.path.join(LOCAL_DATASETS, "ddxplus", "release_test_patients.zip")
    if os.path.exists(local_ddx_val) and os.path.exists(local_ddx_test):
        ddx_val_zip, ddx_test_zip = local_ddx_val, local_ddx_test
        ddx_ready = True
    else:
        req = urllib.request.Request(ddx_meta_url, headers={"User-Agent": "Mozilla/5.0"})
        meta = json.loads(urllib.request.urlopen(req, timeout=20).read().decode("utf-8"))
        fmap = {f["name"]: f["download_url"] for f in meta["files"]}
        ddx_val_zip = fetch_file(fmap["release_validate_patients.zip"], os.path.join(WORK_DIR, "ddx_val.zip"))
        ddx_test_zip = fetch_file(fmap["release_test_patients.zip"], os.path.join(WORK_DIR, "ddx_test.zip"))
        ddx_ready = True
except Exception as exc:
    print(f"[Warn] Skipping DDXPlus external benchmark: {exc}")


# ---------------------------------------------------------------------------
# Helper Metrics (Calibration, Dropout, Active Entropy)
# ---------------------------------------------------------------------------
def multiclass_brier(y_true_idx: np.ndarray, probs: np.ndarray) -> float:
    one_hot = np.zeros_like(probs)
    one_hot[np.arange(len(y_true_idx)), y_true_idx] = 1.0
    return float(np.mean(np.sum((probs - one_hot) ** 2, axis=1)))


def expected_calibration_error(y_true_idx: np.ndarray, probs: np.ndarray, n_bins: int = 10) -> float:
    confs = np.max(probs, axis=1)
    preds = np.argmax(probs, axis=1)
    accs = (preds == y_true_idx).astype(float)
    ece = 0.0
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    for lo, hi in zip(bins[:-1], bins[1:]):
        mask = (confs > lo) & (confs <= hi) if lo > 0 else (confs >= lo) & (confs <= hi)
        if np.any(mask):
            ece += (np.sum(mask) / len(confs)) * abs(np.mean(accs[mask]) - np.mean(confs[mask]))
    return float(ece)


def top_k_acc(y_true_idx: np.ndarray, probs: np.ndarray, k: int = 3) -> float:
    topk = np.argsort(probs, axis=1)[:, -k:]
    return float(np.mean([y_true_idx[i] in topk[i] for i in range(len(y_true_idx))]))


def apply_dropout(X: np.ndarray, rate: float, rng: np.random.Generator) -> np.ndarray:
    if rate <= 0.0:
        return X.copy()
    keep = (rng.random(X.shape) >= rate).astype(X.dtype)
    X_drop = X * keep
    # Guarantee at least 1 symptom remains if original row had any
    empty = (X.sum(axis=1) > 0) & (X_drop.sum(axis=1) == 0)
    for idx in np.where(empty)[0]:
        ones = np.where(X[idx] > 0)[0]
        X_drop[idx, rng.choice(ones)] = 1.0
    return X_drop


def jaccard_predict_proba(X_tr: np.ndarray, y_tr: np.ndarray, X_te: np.ndarray, n_classes: int) -> np.ndarray:
    # Prototype class frequency vectors for interpretable rule-overlap baseline
    protos = np.zeros((n_classes, X_tr.shape[1]), dtype=float)
    for c in range(n_classes):
        protos[c] = (X_tr[y_tr == c].mean(axis=0) > 0.3).astype(float)
    probs = np.zeros((len(X_te), n_classes), dtype=float)
    for i, x in enumerate(X_te):
        inter = np.minimum(protos, x).sum(axis=1)
        union = np.maximum(protos, x).sum(axis=1)
        scores = np.where(union > 0, inter / union, 0.0)
        ex = np.exp(5.0 * (scores - np.max(scores)))
        probs[i] = ex / np.sum(ex)
    return probs


# ---------------------------------------------------------------------------
# 2. Module 1: 41-Disease Symptom Triage (Deduplicated 5-Fold CV + Export)
# ---------------------------------------------------------------------------
print("\n=== [2/4] Training & Evaluating 41-Disease Symptom Model ===")
df = pd.read_csv(itachi_train_path)
df = df.loc[:, ~df.columns.str.startswith("Unnamed")]
df["prognosis"] = df["prognosis"].astype(str).str.strip()
raw_rows = len(df)
df_dedup = df.drop_duplicates().reset_index(drop=True)
dedup_rows = len(df_dedup)

feature_cols = [c for c in df_dedup.columns if c != "prognosis"]
classes = sorted(df_dedup["prognosis"].unique().tolist())
cls_to_idx = {c: i for i, c in enumerate(classes)}

X = df_dedup[feature_cols].values.astype(np.float32)
y = np.array([cls_to_idx[c] for c in df_dedup["prognosis"]], dtype=np.int64)
print(f"itachi9604 rows: raw={raw_rows} -> deduplicated={dedup_rows} | classes={len(classes)} | features={len(feature_cols)}")

skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
rng = np.random.default_rng(42)
results_41 = {}

for drop_rate in (0.0, 0.30):
    oof_probs = {
        "Jaccard Baseline": np.zeros((len(y), len(classes))),
        "Random Forest (d=8)": np.zeros((len(y), len(classes))),
        "L2 Logistic Regression": np.zeros((len(y), len(classes))),
    }
    for tr_idx, va_idx in skf.split(X, y):
        X_tr, y_tr = X[tr_idx], y[tr_idx]
        X_va = apply_dropout(X[va_idx], drop_rate, rng)

        oof_probs["Jaccard Baseline"][va_idx] = jaccard_predict_proba(X_tr, y_tr, X_va, len(classes))

        rf = RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42)
        rf.fit(X_tr, y_tr)
        oof_probs["Random Forest (d=8)"][va_idx] = rf.predict_proba(X_va)

        lr = LogisticRegression(C=2.0, max_iter=1000, random_state=42)
        lr.fit(X_tr, y_tr)
        oof_probs["L2 Logistic Regression"][va_idx] = lr.predict_proba(X_va)

    tag = f"dropout_{int(drop_rate * 100)}pct"
    results_41[tag] = {}
    print(f"\n--- 5-Fold Deduplicated CV (Symptom Dropout = {int(drop_rate * 100)}%) ---")
    for name, probs in oof_probs.items():
        preds = np.argmax(probs, axis=1)
        confs = np.max(probs, axis=1)
        cov45 = float(np.mean(confs >= 0.45))
        acc45 = float(accuracy_score(y[confs >= 0.45], preds[confs >= 0.45])) if cov45 > 0 else 0.0
        m = {
            "top1_acc": round(float(accuracy_score(y, preds)), 4),
            "top3_acc": round(top_k_acc(y, probs, 3), 4),
            "macro_f1": round(float(f1_score(y, preds, average="macro")), 4),
            "brier": round(multiclass_brier(y, probs), 4),
            "ece": round(expected_calibration_error(y, probs), 4),
            "abstention_cov_at_0.45": round(cov45, 4),
            "abstention_acc_at_0.45": round(acc45, 4),
        }
        results_41[tag][name] = m
        print(
            f"{name:24s} | Top1={m['top1_acc']:.3f} | Top3={m['top3_acc']:.3f} | "
            f"F1={m['macro_f1']:.3f} | Brier={m['brier']:.3f} | ECE={m['ece']:.3f} | "
            f"Cov@0.45={m['abstention_cov_at_0.45']:.2f} (Acc={m['abstention_acc_at_0.45']:.3f})"
        )

# Fit final browser-ready L2 Logistic Regression on all deduplicated rows
final_lr = LogisticRegression(C=2.0, max_iter=1000, random_state=42)
final_lr.fit(X, y)

weights_payload = {
    "model_type": "multinomial_logistic_regression_l2",
    "version": "1.0.0",
    "source_dataset": "itachi9604_41diseases_deduplicated",
    "n_train_unique": int(dedup_rows),
    "classes": classes,
    "features": feature_cols,
    "coef": [[round(float(v), 5) for v in row] for row in final_lr.coef_],
    "intercept": [round(float(v), 5) for v in final_lr.intercept_],
}
with open("model_weights.json", "w", encoding="utf-8") as f:
    json.dump(weights_payload, f, separators=(",", ":"))
weights_kb = os.path.getsize("model_weights.json") / 1024.0

# Parity check between exported JSON and scikit-learn
with open("model_weights.json", encoding="utf-8") as f:
    loaded = json.load(f)
W_j = np.array(loaded["coef"], dtype=np.float64)
b_j = np.array(loaded["intercept"], dtype=np.float64)
logits = X[:30] @ W_j.T + b_j
logits -= logits.max(axis=1, keepdims=True)
probs_json = np.exp(logits) / np.exp(logits).sum(axis=1, keepdims=True)
max_parity_err = float(np.max(np.abs(probs_json - final_lr.predict_proba(X[:30]))))
print(f"\nExported model_weights.json: {weights_kb:.2f} KB | max JSON-vs-sklearn parity diff = {max_parity_err:.2e}")


# ---------------------------------------------------------------------------
# 3. External Scale Benchmark: DDXPlus (Large Synthetic Differential Diagnosis)
# ---------------------------------------------------------------------------
ddx_summary = None
if ddx_ready:
    print("\n=== [3/4] External Scale Benchmark: DDXPlus (30k Val -> 30k Test) ===")

    def load_ddx_zip(zpath: str, limit: int = 30000):
        rows_ev, rows_y = [], []
        with zipfile.ZipFile(zpath) as zf:
            with zf.open(zf.namelist()[0]) as raw:
                reader = csv.DictReader(line.decode("utf-8") for line in raw)
                for i, row in enumerate(reader):
                    if i >= limit:
                        break
                    evs = [e.split("_@_")[0] for e in ast.literal_eval(row["EVIDENCES"])]
                    rows_ev.append(set(evs))
                    rows_y.append(row["PATHOLOGY"])
        return rows_ev, rows_y

    ev_tr, y_tr_raw = load_ddx_zip(ddx_val_zip, 30000)
    ev_te, y_te_raw = load_ddx_zip(ddx_test_zip, 30000)
    ddx_vocab = sorted({e for s in ev_tr for e in s})
    ev_idx = {e: i for i, e in enumerate(ddx_vocab)}
    ddx_classes = sorted(set(y_tr_raw))
    c_idx = {c: i for i, c in enumerate(ddx_classes)}

    def vec_ddx(ev_list):
        mat = np.zeros((len(ev_list), len(ddx_vocab)), dtype=np.float32)
        for r, s in enumerate(ev_list):
            for e in s:
                j = ev_idx.get(e)
                if j is not None:
                    mat[r, j] = 1.0
        return mat

    X_ddx_tr = vec_ddx(ev_tr)
    y_ddx_tr = np.array([c_idx[c] for c in y_tr_raw])
    X_ddx_te = vec_ddx(ev_te)
    y_ddx_te = np.array([c_idx.get(c, 0) for c in y_te_raw])

    ddx_lr = LogisticRegression(C=1.0, max_iter=500, random_state=42)
    ddx_lr.fit(X_ddx_tr, y_ddx_tr)
    ddx_probs = ddx_lr.predict_proba(X_ddx_te)
    ddx_preds = np.argmax(ddx_probs, axis=1)
    ddx_summary = {
        "train_n": int(len(y_ddx_tr)),
        "test_n": int(len(y_ddx_te)),
        "n_classes": int(len(ddx_classes)),
        "n_base_evidences": int(len(ddx_vocab)),
        "top1_acc": round(float(accuracy_score(y_ddx_te, ddx_preds)), 4),
        "top3_acc": round(top_k_acc(y_ddx_te, ddx_probs, 3), 4),
        "macro_f1": round(float(f1_score(y_ddx_te, ddx_preds, average="macro")), 4),
        "brier": round(multiclass_brier(y_ddx_te, ddx_probs), 4),
    }
    print(
        f"DDXPlus L2-LogReg (30k/30k, {len(ddx_classes)} diseases) | "
        f"Top1={ddx_summary['top1_acc']:.3f} | Top3={ddx_summary['top3_acc']:.3f} | "
        f"F1={ddx_summary['macro_f1']:.3f} | Brier={ddx_summary['brier']:.3f}"
    )


# ---------------------------------------------------------------------------
# 4. Real Clinical Validation: MIMIC-IV-ED Demo & Mendeley Dengue
# ---------------------------------------------------------------------------
print("\n=== [4/4] Real Clinical Rule Validation (MIMIC-IV-ED & Mendeley Dengue) ===")

with zipfile.ZipFile(mimic_zip_path) as zf:
    triage_member = [n for n in zf.namelist() if n.endswith("ed/triage.csv.gz")][0]
    stays_member = [n for n in zf.namelist() if n.endswith("ed/edstays.csv.gz")][0]
    with gzip.open(zf.open(triage_member), "rt", encoding="utf-8") as f:
        df_tri = pd.read_csv(f)
    with gzip.open(zf.open(stays_member), "rt", encoding="utf-8") as f:
        df_st = pd.read_csv(f)

df_ed = df_tri.merge(df_st[["stay_id", "disposition"]], on="stay_id", how="left")


def news2_vital_score(row) -> tuple[int, bool]:
    score = 0
    red_flag = False
    temp = row.get("temperature")
    if pd.notna(temp):
        temp_c = (temp - 32.0) * 5.0 / 9.0 if temp > 45.0 else temp
        if temp_c <= 35.0:
            score += 3; red_flag = True
        elif temp_c >= 39.1:
            score += 2
        elif temp_c <= 36.0 or temp_c >= 38.1:
            score += 1
    spo2 = row.get("o2sat")
    if pd.notna(spo2):
        if spo2 <= 91:
            score += 3; red_flag = True
        elif spo2 <= 93:
            score += 2
        elif spo2 <= 95:
            score += 1
    rr = row.get("resprate")
    if pd.notna(rr):
        if rr <= 8 or rr >= 25:
            score += 3; red_flag = True
        elif rr >= 21:
            score += 2
        elif rr <= 11:
            score += 1
    sbp = row.get("sbp")
    if pd.notna(sbp):
        if sbp <= 90 or sbp >= 220:
            score += 3; red_flag = True
        elif sbp <= 100:
            score += 2
        elif sbp <= 110:
            score += 1
    hr = row.get("heartrate")
    if pd.notna(hr):
        if hr <= 40 or hr >= 131:
            score += 3; red_flag = True
        elif hr >= 111:
            score += 2
        elif hr <= 50 or hr >= 91:
            score += 1
    return score, red_flag


scores_ed = df_ed.apply(news2_vital_score, axis=1)
df_ed["news2_score"] = [s[0] for s in scores_ed]
df_ed["has_red_flag"] = [s[1] for s in scores_ed]
valid_acuity = df_ed[df_ed["acuity"].notna()].copy()
admitted_mask = valid_acuity["disposition"].isin(["ADMITTED", "TRANSFER"])
mean_news2_admit = float(valid_acuity.loc[admitted_mask, "news2_score"].mean())
mean_news2_home = float(valid_acuity.loc[valid_acuity["disposition"] == "HOME", "news2_score"].mean())
high_acuity_rate_rf = float((valid_acuity.loc[valid_acuity["has_red_flag"], "acuity"] <= 2).mean())

mimic_summary = {
    "n_ed_stays": int(len(df_ed)),
    "n_with_acuity": int(len(valid_acuity)),
    "mean_news2_admitted_or_transfer": round(mean_news2_admit, 2),
    "mean_news2_home": round(mean_news2_home, 2),
    "pct_red_flag_with_esi_1_or_2": round(high_acuity_rate_rf, 4),
}
print(
    f"MIMIC-IV-ED Demo ({len(df_ed)} stays): Mean NEWS2 Admitted/Transfer={mean_news2_admit:.2f} "
    f"vs Home={mean_news2_home:.2f} | Red-Flag ESI<=2 rate={high_acuity_rate_rf:.2%}"
)

df_den = pd.read_csv(dengue_path)
df_den["y_pos"] = (df_den["Outcome"].astype(str).str.strip().str.lower() == "positive").astype(int)
df_den["plt"] = pd.to_numeric(df_den["Platelet Count"], errors="coerce")
df_den["wbc"] = pd.to_numeric(df_den["WBC"], errors="coerce")
df_den["dur"] = pd.to_numeric(df_den["Duration_of_Fever"], errors="coerce")
df_den_clean = df_den.dropna(subset=["plt", "wbc", "dur"]).copy()

# Rule-gating check + simple logistic regression on real CBC features
rule_flag = (df_den_clean["plt"] < 150000) | (df_den_clean["wbc"] < 4000)
tp = int(((rule_flag) & (df_den_clean["y_pos"] == 1)).sum())
fp = int(((rule_flag) & (df_den_clean["y_pos"] == 0)).sum())
fn = int(((~rule_flag) & (df_den_clean["y_pos"] == 1)).sum())
tn = int(((~rule_flag) & (df_den_clean["y_pos"] == 0)).sum())
sens = tp / max(1, tp + fn)
spec = tn / max(1, tn + fp)

X_den = df_den_clean[["plt", "wbc", "dur"]].values
X_den_std = (X_den - X_den.mean(axis=0)) / (X_den.std(axis=0) + 1e-6)
y_den = df_den_clean["y_pos"].values
skf_den = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
oof_den = np.zeros(len(y_den))
for tr, va in skf_den.split(X_den_std, y_den):
    m_den = LogisticRegression(max_iter=500, random_state=42)
    m_den.fit(X_den_std[tr], y_den[tr])
    oof_den[va] = m_den.predict_proba(X_den_std[va])[:, 1]
den_auc = float(roc_auc_score(y_den, oof_den))

dengue_summary = {
    "n_records": int(len(df_den_clean)),
    "rule_plt_lt_150k_or_wbc_lt_4k_sensitivity": round(float(sens), 4),
    "rule_plt_lt_150k_or_wbc_lt_4k_specificity": round(float(spec), 4),
    "logreg_5fold_auroc": round(den_auc, 4),
}
print(
    f"Mendeley Dengue ({len(df_den_clean)} patients): Rule (Plt<150k or WBC<4k) "
    f"Sens={sens:.3f}, Spec={spec:.3f} | LogReg 5-fold AUROC={den_auc:.3f}"
)

eval_summary = {
    "itachi9604_41diseases": {
        "raw_rows": raw_rows,
        "dedup_rows": dedup_rows,
        "weights_size_kb": round(weights_kb, 2),
        "max_parity_diff": max_parity_err,
        "cv_results": results_41,
    },
    "ddxplus_external": ddx_summary,
    "mimic_iv_ed_demo": mimic_summary,
    "mendeley_dengue": dengue_summary,
}
with open("eval_summary.json", "w", encoding="utf-8") as f:
    json.dump(eval_summary, f, indent=2)

print("\nDONE! Download 'model_weights.json' and 'eval_summary.json' from the Files panel on the left.")
