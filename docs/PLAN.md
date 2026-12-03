# NavaMedicus - Project Plan & Submission Checklist

**Tagline:** *Salus ubique, sine rete.* ("Safety everywhere, without a network")  
**Deadline:** Saturday, Dec 5, 2026 at 11:45 WIB (Friday, Dec 4 at 23:45 ET)  
**Target Tracks:** Grand Prize · Excellence in Research & Reproducibility · Most Promising Venture · Best Logo · Best User Interface

## 2-Tier 100% Static PWA Architecture (Zero Backend Server)
1. **Tier 1 - Quick Offline Mode (`sw.js`, `< 200 KB` precache):**
   - `index.html`, `styles.css`, `app.js`, `clinical_engine.js`, `manifest.webmanifest`, `assets/logo-mark-128.webp`, `assets/model_weights.json` (`69.74 KB`, 41 conditions / 132 symptoms).
   - Supports symptom screening + entropy active questioning + Honest Abstention, NEWS2 vitals, 48h `localStorage` Deterioration Velocity, deterministic lab rules, and `@media print` A4 handover PDF.
2. **Tier 2 - Extensive Detailed Pack (`navamedicus-tier2-v13`, on-demand static caching):**
   - `assets/extensive_tfidf_pack.json` (`91.85 KB`, trained by `colab/build_tier2_tfidf.py` on `Symptom2Disease` + `Gretel`, evaluated on unseen `gretel/test.jsonl` at **93.87% Top-1 / 99.53% Top-3**).
   - `ocr_engine.js` + vendored `vendor/tesseract/` (lazy-loaded Wasm Tesseract.js v5.1.1 + `eng.traineddata.gz`, 25-slip live OCR accuracy **100.0%**).
   - `eval.html`, `eval.js`, `eval/ablation_chart.svg`, high-res `assets/logo-mark.webp`.
3. **Colab Clinical Validation (`colab/train_and_eval.py`):**
   - `itachi9604` (deduplicated, 30% dropout, 5-fold CV): L2 LogReg Top-1 **0.957**, Top-3 **0.993**, F1 **0.961**, Brier **0.279** (vs RF d=8 Top-1 **0.934**, Brier **0.662**).
   - `DDXPlus` (30k test, 49 diseases): Top-1 **0.994**, Top-3 **1.000**, F1 **0.992**, Brier **0.012**.
   - `MIMIC-IV-ED Demo` (222 real ED stays): Mean NEWS2 Admitted/Transfer **1.66** vs Home **0.86**; Red-Flag `ESI<=2` rate **94.44%**.
   - `Mendeley Dengue` (1,018 real clinical patients): Rule (`Plt < 150k or WBC < 4k`) Sens **0.933**, Spec **0.988**; LogReg 5-fold AUROC **0.994**.

## Verification & Pre-Submit Checklist
- [x] Verify `assets/model_weights.json` intact and < 80 KB via `python tests/test_clinical_and_export.py`.
- [x] Build & validate `assets/extensive_tfidf_pack.json` (`< 120 KB`, `93.87% Top-1`) via `python colab/build_tier2_tfidf.py`.
- [x] Verify Tier 1 `PRECACHE_ASSETS` raw sum `< 200 KB` and live browser 2-Tier caching + offline reload.
- [ ] Record >= 60s end-to-end video (showing Tier 1 + Tier 2 download + Wi-Fi off reload + PDF handover).
- [ ] Push public GitHub repo, deploy static site (GitHub Pages / Vercel / Netlify), upload `assets/thumbnail-3x2.png`, and submit on Devpost before 11:45 WIB.
