# Devpost Submission Copy - NavaMedicus

## Project Name (60-char limit)
`NavaMedicus: Offline-First Clinical Triage`

## Subtitle / Motto
`OFFLINE CLINICAL TRIAGE | Salus ubique, sine rete.`

## Elevator Pitch (162/200 chars)
`Awaiting lab results or miles from care? Healthcare shouldn't wait for Wi-Fi. Meet NavaMedicus, an offline triage companion. No signal. No server. No blind spots.`

---

## 1. Inspiration, Problem & Target User
Two critical pre-consultation bottlenecks leave patients blind before seeing a physician:
1. **Low-Connectivity Rural & Low-Quota Access:** According to APJII's 2025 survey, ~19-20% of Indonesia's population (~55-57 million people) still lacks reliable connectivity, and studies of primary health centers (*Puskesmas*) report >20% facing limited internet quality, compounding delays in WHO's "Three Delays" care-seeking model.
2. **The Walk-In Lab Gap:** Millions of walk-in lab patients receive blood count PDFs days before their clinic appointment without knowing whether dropping platelets or leukopenia require urgent ER care.

**Target Users:** Patients awaiting follow-up consultations after blood tests, families in intermittent-signal rural regions, and community health workers (*Kader Posyandu* / rural clinics) needing zero-cost, zero-server pre-consultation triage.

---

## 2. What It Does & Zero-Server 2-Tier Architecture
NavaMedicus (*Salus ubique, sine rete.* - "Safety everywhere, without a network") is a **100% static, zero-server Progressive Web App (PWA)** enforced by a strict `connect-src 'self'` Content Security Policy so patient data never leaves the browser. To serve both extreme 2G connectivity and full diagnostic convenience without any backend server, `sw.js` splits static caching into two tiers:

1. **Tier 1 - Quick Offline Mode (< 200 KB precache):**
   - Immediately precaches the core triage app (`index.html`, `styles.css`, `app.js`, `clinical_engine.js`, `assets/logo-mark-128.webp`, and `assets/model_weights.json` at `69.74 KB`).
   - **Differential Symptom Screening + Active Questioning:** L2 Multinomial Logistic Regression over 132 symptoms and 41 conditions (`assets/model_weights.json`), paired with expected entropy-reduction follow-up questions ($H(Y) - \mathbb{E}[H(Y \mid X_j)]$) and an **Honest Abstention Gate** for sparse or tied inputs.
   - **WHO / NEWS2 Vitals & 48h Deterioration Velocity (`clinical_engine.js`):** Deterministic vital red flags plus `localStorage` trajectory tracking across repeated check-ins.
   - **Local Lab Red-Flag Rules & Print Handover:** Instant hematology/glucose danger flagging plus offline `@media print` A4 `Save PDF Handover` and clipboard handover summary.
2. **Tier 2 - Extensive Detailed Pack (Static On-Demand, ~6 MB cached once):**
   - Cached strictly on demand via `CACHE_TIER2` in `navamedicus-tier2-v13` with zero server involvement:
   - **Free-Text Complaint TF-IDF NLP (`assets/extensive_tfidf_pack.json`, `91.85 KB`):** 520-term unigram+bigram TF-IDF L2 Logistic Regression trained on `Symptom2Disease` (1,200 texts) + `Gretel Symptom2Diagnosis` train (853 texts) across 24 mapped conditions.
   - **Offline Bilingual Lab OCR (`ocr_engine.js` + `vendor/tesseract/`):** Self-hosted `Tesseract.js` v5.1.1 Wasm (`eng.traineddata.gz` *tessdata_fast*) with Canvas contrast stretching, supporting Indonesian/English labels and comma/dot decimals, paired with verbatim OCR trace lines and editable manual verification boxes.

---

## 3. Evaluation (Verified Colab + Browser Results)

### A. Colab Multi-Cohort Training & Clinical Validation (`colab/train_and_eval.py`)
1. **`itachi9604` (deduplicated, 30% symptom dropout, 5-fold CV):**
   - **L2 Logistic Regression:** **Top-1 = 0.957**, **Top-3 = 0.993**, **F1 = 0.961**, **Brier = 0.279**
   - **Random Forest (depth=8):** Top-1 = 0.934, Brier = 0.662 (worse Top-1 accuracy and much worse calibration)
   - *Active questioning ablation (2 symptoms + 1 noise, 304 unique profiles):* single-shot Top-1 `58.6%` -> **`78.6%`** after 3 active questions (`0.282` ECE).
2. **`DDXPlus` Benchmark (30k validation -> 30k test, 49 diseases):**
   - **Top-1 = 0.994**, **Top-3 = 1.000**, **F1 = 0.992**, **Brier = 0.012**.
3. **`MIMIC-IV-ED Demo` (222 real ED stays):**
   - **Mean NEWS2:** Admitted / Transfer stays = **1.66** vs. Home stays = **0.86**.
   - **Red-Flag `ESI <= 2` capture rate:** **94.44%**.
4. **`Mendeley Dengue` (1,018 real clinical patients):**
   - **Deterministic Rule (`Plt < 150k or WBC < 4k`):** Sensitivity = **0.933 (93.3%)**, Specificity = **0.988 (98.8%)**.
   - **Logistic Regression (5-fold CV):** **AUROC = 0.994**.

### B. Tier 2 Static Free-Text NLP & Browser OCR
- **Tier 2 TF-IDF Pack (`colab/build_tier2_tfidf.py`, evaluated on `gretel_symptom_to_diagnosis/test.jsonl`, `n=212`):** **Top-1 = 93.87%**, **Top-3 = 99.53%** in `91.85 KB`.
- **Browser Wasm OCR (`eval.html` - 25 Bilingual Lab Slips):** **100.0%** parameter exact match (`100/100`), **100.0%** red-flag tier agreement (`25/25`), **721 ms** mean latency, **90%** mean OCR confidence.

---

## 4. Most Promising Venture - Demand & Path to Adoption
- **Validated Need:** ~55-57M under-connected Indonesians (APJII 2025) and walk-in diagnostic lab patients waiting days before clinic review.
- **Unit Economics:** **\$0.00 marginal server/API cost per triage** (100% static GitHub Pages / CDN delivery; Tier 1 `< 200 KB` installs on 2G, Tier 2 caches ~6 MB once on clinic Wi-Fi).
- **Wedge Adoption Path:** Print a lightweight QR code on paper lab envelopes and rural *Puskesmas* waiting rooms. Patients load Tier 1 instantly (<200 KB), optionally cache Tier 2 on clinic Wi-Fi, keep full triage + OCR offline at home, and bring the A4 printed handover (`Save PDF Handover`) to their appointment.

---

## 5. Honest Limitations (Clinical Honesty)
1. **One-Time Initial Download for Extensive Mode (~6 MB):** Tier 2 (free-text TF-IDF NLP + Tesseract OCR) still requires one stable internet connection on first setup before becoming permanently offline, making 2G downloads fragile; Tier 1 Quick Mode (`< 200 KB`) acts as the reliable low-bandwidth emergency fallback.
2. **Bounded Disease List & Honest Abstention:** The differential engine only covers diseases in its curated training set (41 conditions; 24 mapped NLP classes) and invokes Honest Abstention when confidence is low or ambiguous rather than inventing out-of-scope diagnoses.
3. **Synthetic vs. Local EHR Symptom Data:** Both `itachi9604` and `DDXPlus` symptom benchmarks are synthetic/simulated profiles rather than real Indonesian patient EHRs (real patient validation currently rests on `MIMIC-IV-ED` and `Mendeley Dengue`).
4. **OCR Image-Quality Sensitivity:** Camera blur, steep tilt, shadows, or handwritten slips can cause OCR misreads, which is why human-in-the-loop manual edit fields and verbatim OCR trace lines are mandatory before red-flag evaluation.

---

## 6. 60-Second End-to-End Demo Script
1. **0:00-0:10:** Open NavaMedicus in Chrome showing **Tier 1 Quick Offline Active (<200 KB core)**, then click **Enable Extensive Pack (~6 MB)** so Tier 2 caches locally.
2. **0:10-0:20:** Turn **Wi-Fi OFF / DevTools Offline** and reload the page - NavaMedicus loads instantaneously with zero network requests.
3. **0:20-0:35:** Enter a free-text complaint or click `Dengue fever with low platelets` and answer 1-2 **Follow-up Questions** showing entropy reduction.
4. **0:35-0:50:** Click **Test Built-In Lab Slip** (offline Wasm Tesseract OCR), inspect the verbatim OCR trace beside editable fields, and show the **Urgent: seek ER care** Acuity Card updating live.
5. **0:50-1:00:** Trigger **48h oxygen drop** and **Single vague symptom** (Honest Abstention), click **Save PDF Handover**, and highlight the verified Colab + browser benchmark section below.
