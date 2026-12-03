# NavaMedicus — *Salus ubique, sine rete.*

**Zero-Server 2-Tier Offline Clinical Triage, 48h Deterioration Velocity & Local Lab OCR PWA**

Built for **AI for Medicine: A Global Student Hackathon on the Future of Care**.

![NavaMedicus Hero & Navigation](docs/screenshots/hero-landing.png)

---

## Interface & Visual Tour

| Triage Modes & Handover | Standards & Empirical Validation |
|---|---|
| ![Triage Modes](docs/screenshots/modes-handover.png) | ![Standards & Validation](docs/screenshots/validation-ef.png) |

![About NavaMedicus](docs/screenshots/about-footer.png)

---

## Architecture: 2-Tier 100% Static PWA (Zero Backend Server)

Patients in low-connectivity regions or awaiting doctor consultations after walk-in blood tests need reliable triage that works even on fragile 2G links. **NavaMedicus** runs **100% locally in the browser** (`connect-src 'self'` CSP, zero backend servers, zero external APIs) via a static 2-tier Service Worker (`sw.js`):

1. **Tier 1 — Quick Offline Mode (< 200 KB precache):**
   - Precaches `index.html`, `styles.css`, `app.js`, `clinical_engine.js`, `manifest.webmanifest`, `assets/logo-mark-128.webp`, and `assets/model_weights.json` (`69.74 KB`, L2 Multinomial Logistic Regression over 41 conditions & 132 symptoms).
   - Runs instant symptom screening + single highest-gain entropy follow-up question + **Honest Abstention Gate**, **WHO / NEWS2** vital scoring, **48h Deterioration Velocity** (`localStorage`), and deterministic **blood lab red-flag rules**.
2. **Tier 2 — Extensive Detailed Pack (Static On-Demand, ~6 MB cached once):**
   - Downloaded and cached locally only when the user clicks **Enable Pack & Start Full Triage** (or invokes OCR online), then stays 100% offline in `navamedicus-tier2-v40`:
   - **Free-Text Complaint NLP (`assets/extensive_tfidf_pack.json`, `91.85 KB`):** Unigram+bigram TF-IDF + L2 Logistic Regression trained on `Symptom2Disease` (1,200 texts) + `Gretel Symptom2Diagnosis` train (853 texts) across 24 mapped conditions.
   - **Offline Bilingual Lab OCR (`ocr_engine.js` + `vendor/tesseract/`):** Self-hosted `Tesseract.js` v5.1.1 Wasm (`tesseract-core-simd-lstm.wasm.js` + `tessdata_fast` `eng.traineddata.gz`) extracting `Hb`, `Trombosit/PLT`, `Leukosit/WBC`, and `GDS/Glucose` with verbatim trace lines beside editable inputs.
3. **Offline Doctor Handover PDF (`@media print` & `report/main.typ`):**
   - Native browser A4 Print-to-PDF (`Save PDF Handover`), Clipboard Summary (`Copy Summary`), and reproducible paper template (`report/main.typ` compiled via Typst 0.15.1).

---

## Verified Benchmark Results (`colab/train_and_eval.py` & Local Suite)

| Benchmark | Cohort / Protocol | Key Result |
|---|---|---|
| **Kaggle `itachi9604`** | Deduplicated (`4,961 -> 304`), 30% symptom dropout, 5-fold CV | **L2 LogReg Top-1 = 0.957, Top-3 = 0.993, F1 = 0.961, Brier = 0.279** (beats RF `d=8`: Top-1 = 0.934, Brier = 0.662) |
| **DDXPlus Benchmark** | 30k val -> 30k test across 49 diseases | **Top-1 = 0.994, Top-3 = 1.000, F1 = 0.992, Brier = 0.012** |
| **MIMIC-IV-ED Demo** | 222 real ED stays | Mean NEWS2: Admitted/Transfer = **1.66** vs Home = **0.86**; Red-Flag `ESI<=2` rate = **94.44%** |
| **Mendeley Dengue** | 1,018 real clinical patients | Rule (`Plt < 150k or WBC < 4k`) Sens = **0.933**, Spec = **0.988**; 5-fold LogReg AUROC = **0.994** |
| **Tier 2 TF-IDF NLP** | Held-out `gretel_symptom_to_diagnosis/test.jsonl` (`n=212`) | **Top-1 = 93.87%, Top-3 = 99.53%** (`91.85 KB` static JSON) |
| **Browser Wasm OCR** | `eval.html` (25 bilingual lab slips, ID/EN) | **100.0%** parameter exact match (`100/100`), `721 ms` mean latency, `90%` mean confidence |

---

## Quick Start (Local & Offline Verification)

### 1. Run the Static App Locally
```bash
python -m http.server 8000
```
Open `http://localhost:8000` in Chrome/Edge:
1. Tier 1 (`< 200 KB`) caches immediately on first load (`Tier 1 Quick Offline Active (<200 KB core)`).
2. Click **Enable Pack & Start Full Triage** once while online to cache Tier 2 locally.
3. Toggle **DevTools -> Network -> Offline** (or turn off Wi-Fi), reload, and test free-text matching, 48h trend probes, and **Test Built-In Lab Slip** offline.

### 2. Verify Model Weights, Tier 2 TF-IDF Pack & Browser OCR
```bash
python tests/test_clinical_and_export.py
python colab/build_tier2_tfidf.py
```
For Colab full multi-cohort benchmark reproduction: run `colab/train_and_eval.py`.
For live browser 25-slip OCR benchmarking: open `http://localhost:8000/eval.html`.

---

## Project Structure

```text
.
├── index.html, styles.css, app.js, clinical_engine.js, ocr_engine.js, sw.js
├── eval.html, eval.js, manifest.webmanifest
├── assets/          # Model weights (69.74 KB), Tier 2 TF-IDF (91.85 KB), slang lexicon, WebP visuals
├── vendor/          # Self-hosted Tesseract.js v5.1.1 Wasm + eng.traineddata.gz
├── colab/           # Training & cross-cohort evaluation scripts
├── eval/            # Saved JSON evaluation reports & ablation SVG
├── report/          # Typst paper template (main.typ) & compiled PDF (main.pdf)
├── tests/           # Automated parity & clinical smoke checks
└── docs/            # Design notes, Devpost copy, and README screenshots
```
*(Raw `datasets/` are excluded from Git via `.gitignore`.)*

---

## Honest Limitations (Clinical Honesty)
1. **Initial Extensive Pack Download (~6 MB):** Enabling Tier 2 (free-text TF-IDF NLP + Tesseract OCR) requires one stable connection initially before caching offline; Tier 1 Quick Mode guarantees instant 2G fallback.
2. **Closed Disease Scope & Abstention:** The differential model only scores conditions in its curated list (41 diseases; 24 mapped NLP classes) and triggers Honest Abstention rather than guessing when input is sparse or ambiguous.
3. **Synthetic Symptom Datasets:** `itachi9604` and `DDXPlus` symptom evaluations use simulated/curated profiles rather than Indonesian primary-care medical records (real clinical data validated so far are `MIMIC-IV-ED` and `Mendeley Dengue`).
4. **OCR Photo Sensitivity:** Lab slip OCR accuracy degrades under severe blur, steep camera tilt, or handwriting, making editable numeric fields and verbatim evidence traces mandatory (`human-in-the-loop`).

---

## Attributions & Datasets
- **Symptom Datasets:** `itachi9604`, `DDXPlus`, `Symptom2Disease`, `gretel_symptom_to_diagnosis`.
- **Real Clinical Cohorts:** *MIMIC-IV-ED Demo v2.2* (PhysioNet, 222 stays), Mendeley *Dengue Clinical Dataset* (1,018 patients).
- **Client-Side OCR & Typesetting:** `Tesseract.js` v5.1.1 + `tesseract.js-core` v5.1.0 + `tessdata_fast` (`vendor/tesseract/`), `Typst` 0.15.1 (`report/main.typ`).

## AI Tool Disclosure
AI coding assistants (Google Antigravity / Gemini) assisted with UI scaffolding, documentation, and verification scripts; all clinical thresholds, anti-leakage protocols, Colab experiments, and evaluation metrics were directed and verified by the author.
