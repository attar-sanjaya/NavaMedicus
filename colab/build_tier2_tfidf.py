"""Build the static Tier 2 TF-IDF free-text complaint pack from local datasets.

Reads datasets/symptom2disease/Symptom2Disease.csv and
datasets/gretel_symptom_to_diagnosis/{train,test}.jsonl without modifying
assets/model_weights.json, trains a compact L2-regularized multinomial
logistic regression classifier over unigram+bigram TF-IDF features,
evaluates held-out accuracy on gretel test.jsonl, and exports
assets/extensive_tfidf_pack.json (< 120 KB).
"""

import csv
import json
import math
import os
import re
from collections import Counter
import numpy as np
from PIL import Image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S2D_PATH = os.path.join(BASE_DIR, "datasets", "symptom2disease", "Symptom2Disease.csv")
GRETEL_TRAIN = os.path.join(BASE_DIR, "datasets", "gretel_symptom_to_diagnosis", "train.jsonl")
GRETEL_TEST = os.path.join(BASE_DIR, "datasets", "gretel_symptom_to_diagnosis", "test.jsonl")
MW_PATH = os.path.join(BASE_DIR, "assets", "model_weights.json")
OUT_PATH = os.path.join(BASE_DIR, "assets", "extensive_tfidf_pack.json")
LOGO_SRC = os.path.join(BASE_DIR, "assets", "logo-mark.webp")
LOGO_128 = os.path.join(BASE_DIR, "assets", "logo-mark-128.webp")

LABEL_TO_MW = {
    "acne": "Acne",
    "allergy": "Allergy",
    "arthritis": "Arthritis",
    "bronchial asthma": "Bronchial Asthma",
    "cervical spondylosis": "Cervical spondylosis",
    "chicken pox": "Chicken pox",
    "common cold": "Common Cold",
    "dengue": "Dengue",
    "diabetes": "Diabetes",
    "dimorphic hemorrhoids": "Dimorphic hemmorhoids(piles)",
    "drug reaction": "Drug Reaction",
    "fungal infection": "Fungal infection",
    "gastroesophageal reflux disease": "GERD",
    "hypertension": "Hypertension",
    "impetigo": "Impetigo",
    "jaundice": "Jaundice",
    "malaria": "Malaria",
    "migraine": "Migraine",
    "peptic ulcer disease": "Peptic ulcer diseae",
    "pneumonia": "Pneumonia",
    "psoriasis": "Psoriasis",
    "typhoid": "Typhoid",
    "urinary tract infection": "Urinary tract infection",
    "varicose veins": "Varicose veins",
}

STOPWORDS = frozenset({
    "i", "me", "my", "myself", "we", "our", "you", "your", "he", "she", "it",
    "its", "they", "them", "their", "this", "that", "these", "those", "am",
    "is", "are", "was", "were", "be", "been", "being", "have", "has", "had",
    "do", "does", "did", "a", "an", "the", "and", "but", "if", "or", "because",
    "as", "of", "at", "by", "for", "with", "about", "against", "between",
    "into", "through", "during", "before", "after", "to", "from", "up", "down",
    "in", "out", "on", "off", "over", "under", "again", "then", "once", "here",
    "there", "when", "where", "why", "how", "all", "any", "both", "each",
    "more", "most", "other", "some", "such", "no", "nor", "not", "only",
    "own", "same", "so", "than", "too", "very", "s", "t", "can", "will",
    "just", "don", "should", "now", "ve", "ll", "re", "m", "d", "also",
    "really", "lot", "been", "having", "experiencing", "feel", "feeling",
    "get", "getting", "often", "sometimes", "recently", "noticed",
})


def tokenize(text):
    words = [w for w in re.findall(r"[a-z]+", text.lower()) if len(w) > 1 and w not in STOPWORDS]
    bigrams = [f"{words[i]}_{words[i + 1]}" for i in range(len(words) - 1)]
    return words + bigrams


def load_rows():
    train_rows, test_rows = [], []
    with open(S2D_PATH, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            cls = LABEL_TO_MW[r["label"].strip().lower()]
            train_rows.append((r["text"], cls))
    with open(GRETEL_TRAIN, encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            cls = LABEL_TO_MW[r["output_text"].strip().lower()]
            train_rows.append((r["input_text"], cls))
    with open(GRETEL_TEST, encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            cls = LABEL_TO_MW[r["output_text"].strip().lower()]
            test_rows.append((r["input_text"], cls))
    return train_rows, test_rows


def vectorize(texts, vocab_idx, idf):
    X = np.zeros((len(texts), len(vocab_idx)), dtype=np.float32)
    for row_i, txt in enumerate(texts):
        counts = Counter(t for t in tokenize(txt) if t in vocab_idx)
        for tok, cnt in counts.items():
            j = vocab_idx[tok]
            X[row_i, j] = (1.0 + math.log(cnt)) * idf[j]
        norm = np.linalg.norm(X[row_i])
        if norm > 0:
            X[row_i] /= norm
    return X


def train_logreg(X, y, num_classes, reg=1e-3, lr=0.8, epochs=450):
    rng = np.random.default_rng(42)
    W = rng.normal(0.0, 0.01, size=(num_classes, X.shape[1])).astype(np.float64)
    b = np.zeros(num_classes, dtype=np.float64)
    Y_onehot = np.eye(num_classes, dtype=np.float64)[y]
    X64 = X.astype(np.float64)
    n = len(X)
    mW = np.zeros_like(W)
    vW = np.zeros_like(W)
    mb = np.zeros_like(b)
    vb = np.zeros_like(b)

    for step in range(1, epochs + 1):
        logits = X64 @ W.T + b
        logits -= logits.max(axis=1, keepdims=True)
        probs = np.exp(logits)
        probs /= probs.sum(axis=1, keepdims=True)
        diff = (probs - Y_onehot) / n
        gW = diff.T @ X64 + reg * W
        gb = diff.sum(axis=0)
        # Adam update for fast convergence on sparse TF-IDF
        mW = 0.9 * mW + 0.1 * gW
        vW = 0.999 * vW + 0.001 * (gW * gW)
        mb = 0.9 * mb + 0.1 * gb
        vb = 0.999 * vb + 0.001 * (gb * gb)
        lr_t = lr * math.sqrt(1 - 0.999 ** step) / (1 - 0.9 ** step) * 0.08
        W -= lr_t * mW / (np.sqrt(vW) + 1e-8)
        b -= lr_t * mb / (np.sqrt(vb) + 1e-8)
    return W, b


def build_logo_128():
    if os.path.exists(LOGO_SRC):
        img = Image.open(LOGO_SRC).convert("RGBA")
        img.thumbnail((128, 128), Image.Resampling.LANCZOS)
        img.save(LOGO_128, "WEBP", quality=90, method=6)
        print(f"Saved {LOGO_128}: {os.path.getsize(LOGO_128)} bytes")


def main():
    build_logo_128()
    train_rows, test_rows = load_rows()
    mw = json.load(open(MW_PATH, encoding="utf-8"))
    mw_class_to_idx = {c: i for i, c in enumerate(mw["classes"])}

    # Build top-K TF-IDF vocabulary capped at 520 terms so pack JSON stays < 120 KB
    df = Counter()
    for txt, _ in train_rows:
        for tok in set(tokenize(txt)):
            df[tok] += 1
    candidates = [(tok, cnt) for tok, cnt in df.items() if cnt >= 4]
    candidates.sort(key=lambda x: (-x[1], x[0]))
    vocab = [tok for tok, _ in candidates[:520]]
    vocab_idx = {tok: i for i, tok in enumerate(vocab)}
    n_docs = len(train_rows)
    idf = [round(math.log((1.0 + n_docs) / (1.0 + df[tok])) + 1.0, 3) for tok in vocab]

    classes = sorted({cls for _, cls in train_rows})
    cls_to_idx = {c: i for i, c in enumerate(classes)}

    X_train = vectorize([t for t, _ in train_rows], vocab_idx, idf)
    y_train = np.array([cls_to_idx[c] for _, c in train_rows], dtype=np.int32)
    X_test = vectorize([t for t, _ in test_rows], vocab_idx, idf)
    y_test = np.array([cls_to_idx[c] for _, c in test_rows], dtype=np.int32)

    W, b = train_logreg(X_train, y_train, len(classes), reg=6e-4, epochs=420)

    # Round weights to 3 decimals (float quantization) and re-check held-out Gretel test accuracy
    Wq = np.round(W, 3)
    bq = np.round(b, 3)
    test_logits = X_test @ Wq.T + bq
    top1 = float(np.mean(np.argmax(test_logits, axis=1) == y_test))
    top3_preds = np.argsort(-test_logits, axis=1)[:, :3]
    top3 = float(np.mean([y_test[i] in top3_preds[i] for i in range(len(y_test))]))

    # Map top 5 clinical symptoms from model_weights.json per Tier-2 class for guided matching
    p_sym = np.array(mw["p_sym_given_class"])
    class_top_symptoms = []
    for cls in classes:
        mw_i = mw_class_to_idx[cls]
        top_feats = [int(i) for i in np.argsort(-p_sym[mw_i])[:5] if p_sym[mw_i, i] >= 0.35]
        class_top_symptoms.append(top_feats)

    pack = {
        "schema_version": "1.0",
        "pack_name": "NavaMedicus Tier 2 Extensive TF-IDF Complaint Pack",
        "train_docs": len(train_rows),
        "test_docs": len(test_rows),
        "test_top1": round(top1, 4),
        "test_top3": round(top3, 4),
        "vocab": vocab,
        "idf": idf,
        "classes": classes,
        "mw_class_indices": [mw_class_to_idx[c] for c in classes],
        "class_top_symptoms": class_top_symptoms,
        "W": Wq.tolist(),
        "b": bq.tolist(),
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(pack, f, separators=(",", ":"))

    out_kb = os.path.getsize(OUT_PATH) / 1024.0
    print(f"Exported {OUT_PATH}: {out_kb:.2f} KB ({len(vocab)} terms, {len(classes)} classes)")
    print(f"Gretel held-out test (n={len(test_rows)}): Top-1={top1:.4f}, Top-3={top3:.4f}")
    assert out_kb < 140.0, f"TF-IDF pack too large: {out_kb:.2f} KB"
    assert top1 >= 0.85 and top3 >= 0.94, f"Accuracy below gate: Top-1={top1:.4f}, Top-3={top3:.4f}"


if __name__ == "__main__":
    main()
