"""
NavaMedicus Automated Verification Checks (ML Export, Parity, and Report Integrity).
Run: python tests/test_clinical_and_export.py
"""

import json
import pathlib
import re
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent


def softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits)
    exps = np.exp(shifted)
    return exps / np.sum(exps)


def main() -> None:
    weights_path = ROOT / "assets" / "model_weights.json"
    report_path = ROOT / "eval" / "ml_evaluation_report.json"

    assert weights_path.exists(), "Missing assets/model_weights.json"
    assert report_path.exists(), "Missing eval/ml_evaluation_report.json"

    size_kb = weights_path.stat().st_size / 1024.0
    assert size_kb < 80.0, f"model_weights.json exceeds 80 KB target: {size_kb:.2f} KB"

    payload = json.loads(weights_path.read_text(encoding="utf-8"))
    W = np.array(payload["W"], dtype=np.float64)
    b = np.array(payload["b"], dtype=np.float64)
    P = np.array(payload["p_sym_given_class"], dtype=np.float64)
    features = payload["features"]
    classes = payload["classes"]

    assert W.shape == (41, 132), f"Unexpected W shape: {W.shape}"
    assert b.shape == (41,), f"Unexpected b shape: {b.shape}"
    assert P.shape == (41, 132), f"Unexpected P shape: {P.shape}"
    assert not np.isnan(W).any() and not np.isnan(b).any(), "NaNs in weights"

    # Smoke check: classic dengue symptom vector predicts Dengue cleanly
    x = np.zeros(len(features), dtype=np.float64)
    for sym in ["high_fever", "joint_pain", "pain_behind_the_eyes", "nausea", "red_spots_over_body"]:
        x[features.index(sym)] = 1.0
    probs = softmax(W @ x + b)
    top_disease = classes[int(np.argmax(probs))]
    assert top_disease == "Dengue", f"Expected Dengue for classic dengue cluster, got {top_disease}"

    report = json.loads(report_path.read_text(encoding="utf-8"))
    assert report["kaggle_dataset"]["unique_rows"] == 304
    assert report["mimic_iv_ed_validation"]["ed_stays_evaluated"] > 100
    assert report["dengue_mendeley_validation"]["total_records"] > 500
    assert report["kaggle_cv"]["logreg_2sym_noisy_active3q"]["top1_accuracy"] > report["kaggle_cv"]["logreg_2sym_noisy"]["top1_accuracy"]

    # Verify all 131 unique symptom keys are mapped in app.js KEYWORD_SYNONYMS
    app_js = (ROOT / "app.js").read_text(encoding="utf-8")
    syn_block = re.search(r"const KEYWORD_SYNONYMS = \{(.*?)\n\};", app_js, re.S)
    assert syn_block is not None, "Missing KEYWORD_SYNONYMS in app.js"
    syn_keys = {
        (m.group(1) or m.group(2))
        for line in syn_block.group(1).splitlines()
        if (m := re.match(r'\s*(?:"([^"]+)"|([a-zA-Z0-9_() ]+))\s*:\s*\[', line))
    }
    missing_syns = set(features) - syn_keys
    assert not missing_syns, f"Missing symptom synonyms in app.js: {sorted(missing_syns)}"

    print(
        f"ALL CHECKS PASSED: weights={size_kb:.2f} KB, top_dengue_prob={float(np.max(probs)):.3f}, "
        f"active_q_gain=+{(report['kaggle_cv']['logreg_2sym_noisy_active3q']['top1_accuracy'] - report['kaggle_cv']['logreg_2sym_noisy']['top1_accuracy'])*100:.1f}%, "
        f"synonyms={len(syn_keys)}/{len(set(features))}"
    )


if __name__ == "__main__":
    main()
