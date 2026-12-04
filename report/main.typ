// NavaMedicus Clinical Pre-Consultation & Laboratory Handover Report (Typst 0.15.1)
// Compile directly: typst compile --root . report/main.typ

#let nm_navy = rgb("#103048")
#let nm_teal = rgb("#146E74")
#let nm_ink = rgb("#182026")
#let nm_muted = rgb("#52606D")
#let nm_rule = rgb("#CBD5E1")
#let nm_hair = rgb("#E2E8F0")
#let nm_soft = rgb("#F8FAFC")

#set page(
  paper: "a4",
  margin: (top: 34mm, bottom: 20mm, left: 20mm, right: 20mm),
  header-ascent: 7mm,
  footer-descent: 6mm,
  header: [
    #block(
      width: 100%,
      inset: (bottom: 7pt),
      stroke: (bottom: 1.6pt + nm_navy),
      grid(
        columns: (auto, 1fr),
        gutter: 10pt,
        align: horizon,
        image("../assets/logo-mark-128.webp", width: 30pt),
        [
          #text(font: ("Candara", "Calibri", "Arial"), size: 15.5pt, weight: "bold", fill: nm_navy)[Nava]#text(font: ("Candara", "Calibri", "Arial"), size: 15.5pt, weight: "bold", fill: nm_teal)[Medicus]
          #h(7pt)
          #text(font: ("Candara", "Calibri", "Arial"), size: 9.2pt, weight: 400, style: "italic", fill: nm_muted)[Salus ubique, sine rete.]
          \
          #text(font: ("Candara", "Calibri", "Arial"), size: 8pt, weight: "bold", tracking: 0.9pt, fill: nm_navy)[PRE-CONSULTATION CLINICAL & LABORATORY REPORT]
        ],
      ),
    )
  ],
  footer: context [
    #set text(font: ("Candara", "Calibri", "Arial"), size: 8pt, fill: nm_muted)
    #line(length: 100%, stroke: 0.5pt + nm_rule)
    #v(3pt)
    #align(right)[Page #counter(page).display() of #counter(page).final().first()]
  ],
)

#set text(
  font: ("Candara", "Calibri", "Arial"),
  size: 9.6pt,
  fill: nm_ink,
  hyphenate: false,
  number-width: "tabular",
)
#set par(leading: 0.66em, justify: true)
#set list(
  marker: text(fill: nm_teal, size: 7pt)[■],
  indent: 4pt,
  body-indent: 7pt,
  spacing: 0.72em,
)
#show table: set par(justify: false)

// Break ultra-long unbroken tokens safely inside margins without clipping glyph descenders
#show regex("[^\\s]{28,}"): it => {
  let chars = it.text.clusters()
  chars.chunks(18).map(c => c.join()).join(sym.zws)
}

// ponytail: lightweight numeric & vital parsers so prose adapts directly to app inputs
#let parse_num(s) = {
  let clean = str(s).trim().replace(",", "")
  let m = clean.match(regex("([0-9]+(\\.[0-9]+)?)"))
  if clean == "" or clean == "n/a" or clean == "-" or m == none { none } else { float(m.captures.at(0)) }
}

#let parse_bp(bp_str) = {
  let parts = str(bp_str).split("/")
  if parts.len() >= 2 { (parse_num(parts.at(0)), parse_num(parts.at(1))) } else { (parse_num(bp_str), none) }
}

#let lab_status(kind, val_str) = {
  let v = parse_num(val_str)
  if v == none { ("NOT RECORDED", nm_muted, none) } else if kind == "hb" {
    if v < 10.0 { ("CRITICAL LOW", rgb("#B91C1C"), rgb("#FEF2F2")) } else if v < 12.0 { ("LOW", rgb("#B45309"), rgb("#FFFBEB")) } else { ("WITHIN RANGE", rgb("#15803D"), none) }
  } else if kind == "plt" {
    if v < 100000 { ("URGENT LOW", rgb("#B91C1C"), rgb("#FEF2F2")) } else if v < 150000 { ("LOW", rgb("#B45309"), rgb("#FFFBEB")) } else { ("WITHIN RANGE", rgb("#15803D"), none) }
  } else if kind == "wbc" {
    if v < 4000 { ("LEUKOPENIA", rgb("#B45309"), rgb("#FFFBEB")) } else if v > 15000 { ("LEUKOCYTOSIS", rgb("#B45309"), rgb("#FFFBEB")) } else { ("WITHIN RANGE", rgb("#15803D"), none) }
  } else {
    if v < 70 { ("HYPOGLYCEMIA", rgb("#B91C1C"), rgb("#FEF2F2")) } else if v >= 250 { ("HYPERGLYCEMIA", rgb("#B91C1C"), rgb("#FEF2F2")) } else if v >= 140 { ("ELEVATED", rgb("#B45309"), rgb("#FFFBEB")) } else { ("WITHIN RANGE", rgb("#15803D"), none) }
  }
}

#let condition_note(name, is_top) = {
  let k = lower(str(name))
  if k.contains("dengue") [
    Acute mosquito-borne viral illness marked by high fever, retro-orbital/joint pain, petechiae, leukopenia, and thrombocytopenia; monitor closely for plasma leakage or bleeding during defervescence.
  ] else if k.contains("typhoid") [
    Systemic enteric fever (*Salmonella* Typhi) causing sustained fever, malaise, and gastrointestinal discomfort; overlaps early dengue clinically and requires blood culture or serology to differentiate.
  ] else if k.contains("malaria") [
    Vector-borne febrile infection characterized by cyclical fever, chills, headache, and potential thrombocytopenia; requires rapid diagnostic testing or blood smear in endemic exposure.
  ] else if k.contains("pneumonia") [
    Lower respiratory tract infection affecting alveolar gas exchange; correlate with respiratory rate, SpO2, cough, and chest auscultation or radiography.
  ] else if k.contains("gastroenteritis") or k.contains("gerd") or k.contains("ulcer") [
    Gastrointestinal mucosal or motility syndrome; assess hydration status, persistent vomiting, abdominal guarding, or GI bleeding risk.
  ] else if k.contains("diabetes") or k.contains("hypoglycemia") [
    Metabolic glycemic disorder; correlate directly with capillary/venous blood glucose, hydration status, and ketonuria or neuroglycopenic symptoms.
  ] else if k.contains("hypertension") [
    Elevated systemic arterial pressure; evaluate serial BP readings alongside headache, chest discomfort, or end-organ red flags.
  ] else if is_top [
    Primary statistical match within the 41-condition symptom profile; correlate directly with focused physical exam and confirmatory diagnostics.
  ] else [
    Secondary differential sharing overlapping symptom features; retain on differential until ruled out clinically.
  ]
}

#let section_heading(numeral, title, kicker) = {
  v(9pt)
  block(breakable: false, sticky: true)[
    #text(font: ("Candara", "Calibri", "Arial"), size: 7.4pt, weight: "bold", tracking: 0.9pt, fill: nm_teal)[#kicker]\
    #v(1pt)
    #text(font: ("Candara", "Calibri", "Arial"), size: 12pt, weight: "bold", fill: nm_navy)[#numeral. #title]
    #v(2pt)
    #line(length: 100%, stroke: 0.8pt + nm_navy)
    #v(4pt)
  ]
}

#let triage_report(
  patient_name: "Budi Santoso (Sample Case)",
  patient_age: "29 Years",
  patient_dob: "12 April 1997",
  generated_at: "2026-12-04 19:10 WIB",
  mode_label: "Tier 1 (<200 KB) + Tier 2 Extensive Pack",
  urgency_tier: "URGENT: SEEK ER CARE",
  news2_score: 4,
  bmi_text: "21.3 (Normal)",
  complaint_text: "High fever for 3 days, retro-orbital headache, nausea, and petechiae on forearms.",
  symptoms: "High Fever, Joint Pain, Pain Behind The Eyes, Nausea, Red Spots Over Body",
  nlp_summary: "Dengue (89%) · Typhoid (6%) · Malaria (3%)",
  differentials: (
    ("Dengue", "84%"),
    ("Typhoid", "9%"),
    ("Malaria", "4%"),
  ),
  vitals: (
    weight: "60",
    height: "168",
    temp: "39.2",
    hr: "108",
    bp: "104/70",
    spo2: "97",
    rr: "20",
  ),
  labs: (
    hb: "12.4",
    plt: "82000",
    wbc: "3400",
    glucose: "104",
  ),
  triggers: (
    "Severe thrombocytopenia: Platelets 82,000 /uL (< 100,000 /uL urgent gate)",
    "Leukopenia: WBC 3,400 /uL (< 4,000 /uL alert gate)",
    "NEWS2 aggregate physiological score = 4 (pyrexia 39.2 C + sinus tachycardia 108 bpm)",
  ),
  history_rows: (
    ("Dec 2, 16:00", "38.1 C", "92 bpm", "98%", "138000 /uL"),
    ("Dec 3, 15:00", "39.2 C", "108 bpm", "97%", "82000 /uL"),
  ),
  ocr_excerpt: "Hemoglobin (Hb): 12.4 g/dL | Trombosit (PLT): 82.000 /uL | Leukosit (WBC): 3.400 /uL | Glukosa (GDS): 104 mg/dL",
  abstained: false,
) = {
  let tier_fg = if urgency_tier.contains("URGENT") { rgb("#991B1B") } else if urgency_tier.contains("PROMPT") { rgb("#92400E") } else { rgb("#166534") }

  // Patient Identification & Encounter Strip
  block(
    width: 100%,
    stroke: (top: 0.6pt + nm_rule, bottom: 0.6pt + nm_rule),
    inset: (y: 7pt),
    grid(
      columns: (1.45fr, 0.72fr, 1.03fr, 1.2fr),
      gutter: 10pt,
      [
        #text(size: 7.2pt, weight: "bold", tracking: 0.7pt, fill: nm_muted)[PATIENT NAME]\
        #v(1pt)
        #text(size: 10pt, weight: "bold", fill: nm_navy)[#patient_name]
      ],
      [
        #text(size: 7.2pt, weight: "bold", tracking: 0.7pt, fill: nm_muted)[AGE]\
        #v(1pt)
        #text(size: 10pt, weight: "semibold", fill: nm_ink)[#patient_age]
      ],
      [
        #text(size: 7.2pt, weight: "bold", tracking: 0.7pt, fill: nm_muted)[DATE OF BIRTH]\
        #v(1pt)
        #text(size: 10pt, weight: "semibold", fill: nm_ink)[#patient_dob]
      ],
      [
        #text(size: 7.2pt, weight: "bold", tracking: 0.7pt, fill: nm_muted)[APP ASSESSMENT DATE]\
        #v(1pt)
        #text(size: 10pt, weight: "semibold", fill: nm_ink)[#generated_at]
      ],
    ),
  )

  // Section I: Reader Guide & Terminology Orientation
  section_heading("I", "Reader Guide: Clinical Terms & App Screening Architecture", "METHODOLOGY ORIENTATION")
  table(
    columns: (1.25fr, 3.35fr),
    inset: (x: 5.5pt, y: 4.5pt),
    stroke: (x: none, y: 0.5pt + nm_hair),
    fill: (_, row) => if row == 0 { nm_soft } else { none },
    [*Term / Module*], [*Clinical Meaning & Role in This Report*],
    [*NEWS2*], [National Early Warning Score 2: a standardized physiological acuity sum (`0` baseline; `>= 3` in a single parameter or `>= 5` total warrants urgent clinical review) calculated from body temperature, heart rate, systolic blood pressure, oxygen saturation (SpO2), and respiratory rate.],
    [*Tier 1 Model*], [Core offline L2 Multinomial Logistic Regression (`69.74 KB`) over `41` curated conditions, paired with entropy-guided differential follow-up questions.],
    [*Tier 2 NLP Pack*], [Optional offline TF-IDF semantic classifier (#mode_label) that screens the patient's free-text complaint independently of structured symptom chips.],
    [*48h Velocity & Abstention*], [Compares repeated local check-ins over time to detect clinical deterioration early. *Honest Abstention* withholds condition percentages when inputs are too sparse or ambiguous.],
  )

  // Section II: Pure Typographic Clinical Triage Determination
  section_heading("II", "Triage Determination & Patient Health Synthesis", "PRIMARY CLINICAL IMPRESSION")
  grid(
    columns: (1fr, auto),
    gutter: 14pt,
    align: bottom,
    [
      #text(size: 7.4pt, weight: "bold", tracking: 0.7pt, fill: nm_muted)[ASSIGNED TRIAGE PRIORITY]\
      #text(font: ("Candara", "Calibri", "Arial"), size: 15pt, weight: "bold", fill: tier_fg)[#urgency_tier]
    ],
    align(right)[
      #text(size: 8.8pt, fill: nm_muted)[NEWS2 Score: ]#text(size: 10.2pt, weight: "bold", fill: nm_navy)[#news2_score]
      #h(10pt)
      #text(size: 8.8pt, fill: nm_muted)[BMI: ]#text(size: 9.8pt, weight: "semibold", fill: nm_ink)[#bmi_text]
    ],
  )
  v(5pt)
  if triggers.len() > 0 [
    Based on the patient's submitted symptoms, physiological vital signs, and human-verified laboratory results, NavaMedicus classifies this encounter as *#urgency_tier* (NEWS2 = #news2_score, BMI = #bmi_text). Escalation is driven directly by the following active clinical triggers: #triggers.join("; "). Taken together, these findings reflect acute systemic physiological stress and hematologic warning signs that require timely physician evaluation rather than routine home observation.
  ] else [
    Based on the recorded intake, no acute NEWS2 physiological derangements or critical laboratory red-flag thresholds were exceeded (NEWS2 = #news2_score, BMI = #bmi_text). Current status aligns with *#urgency_tier*; continue structured hydration, periodic temperature checks, and seek immediate clinical care if warning signs develop.
  ]

  // Section III: Detailed Disease & Symptom Analysis Based on User Health Data
  section_heading("III", "Condition Screening & Disease Relevance to Patient Data", "SYMPTOM & DIFFERENTIAL ANALYSIS")
  [#text(weight: "bold", fill: nm_navy)[Patient Free-Text Narrative:] #complaint_text]
  v(3pt)
  [#text(weight: "bold", fill: nm_navy)[Structured Symptoms Selected:] #symptoms]
  if nlp_summary != "" [
    #v(3pt)
    #text(weight: "bold", fill: nm_navy)[Tier 2 Free-Text NLP Screening Output:] #nlp_summary
  ]
  v(6pt)
  if abstained [
    *Honest Abstention Active:* The endorsed symptoms are currently too sparse or non-specific to differentiate reliably across the 41 conditions in Tier 1. Condition percentages are withheld to prevent premature diagnostic anchoring; rely on Section IV (Vital Signs) and Section V (Laboratory Panel) for immediate clinical risk gating.
  ] else if type(differentials) == str [
    *Screened Differential Summary:* #differentials. These probabilities reflect closed-set statistical alignment with the endorsed symptom cluster and must be confirmed against physical examination and laboratory markers.
  ] else [
    #block(breakable: false)[
      #table(
        columns: (1.2fr, 0.65fr, 2.75fr),
        inset: (x: 5.5pt, y: 4.5pt),
        stroke: (x: none, y: 0.5pt + nm_hair),
        fill: (_, row) => if row == 0 { nm_soft } else { none },
        [*Screened Condition*], [*Match*], [*Clinical Explanation Relative to Patient Data*],
        ..differentials.enumerate().map(((idx, item)) => (
          text(weight: if idx == 0 { "bold" } else { "regular" }, fill: nm_navy)[#item.at(0)],
          text(weight: if idx == 0 { "bold" } else { "regular" })[#item.at(1)],
          condition_note(item.at(0), idx == 0),
        )).flatten(),
      )
      #v(4pt)
      #let top_cond = if differentials.len() > 0 { differentials.at(0).at(0) } else { "the primary screened condition" }
      #let top_prob = if differentials.len() > 0 { differentials.at(0).at(1) } else { "n/a" }
      *Why This Condition Profile Fits the Patient's Data:* Both the structured symptom profile (Tier 1: *#top_cond* at *#top_prob*) and the free-text screening (#if nlp_summary != "" { nlp_summary } else { "not separately scored" }) converge on the same clinical pattern. The patient's recorded symptom cluster (#symptoms), combined with the physiological and laboratory findings detailed below, provides strong clinical context for targeted physician confirmation (such as NS1 antigen/IgM-IgG serology, blood cultures, or focused imaging).
    ]
  ]

  // Section IV: Physiological Vital Signs & Detailed Dynamic Interpretation
  section_heading("IV", "Physiological Vital Signs & Hemodynamic Interpretation", "PHYSICAL OBSERVATION")
  let t_num = parse_num(vitals.temp)
  let hr_num = parse_num(vitals.hr)
  let (sbp_num, dbp_num) = parse_bp(vitals.bp)
  let spo2_num = parse_num(vitals.spo2)
  let rr_num = parse_num(vitals.rr)
  let pp_num = if sbp_num != none and dbp_num != none { calc.round(sbp_num - dbp_num) } else { none }
  block(breakable: false)[
    #table(
      columns: (1.25fr, 1.0fr, 1.15fr, 1.9fr),
      inset: (x: 5.5pt, y: 4.5pt),
      stroke: (x: none, y: 0.5pt + nm_hair),
      fill: (_, row) => if row == 0 { nm_soft } else { none },
      [*Parameter*], [*Measured*], [*Reference Range*], [*Physiological Significance*],
      [Body Temperature], [#vitals.temp C], [36.1 - 37.8 C], [#if t_num == none [Not recorded] else if t_num >= 38.5 [Significant pyrexia; raises metabolic & fluid demand] else if t_num > 37.8 [Low-grade fever] else if t_num < 36.0 [Hypothermia alert] else [Normothermic]],
      [Heart Rate (Pulse)], [#vitals.hr bpm], [51 - 90 bpm], [#if hr_num == none [Not recorded] else if hr_num > 100 [Sinus tachycardia; monitor fever vs. hypovolemia] else if hr_num > 90 [Mildly elevated resting pulse] else if hr_num < 51 [Bradycardia alert] else [Normal resting rate]],
      [Blood Pressure], [#vitals.bp mmHg], [111 - 139 systolic], [#if sbp_num == none [Not recorded] else if sbp_num < 90 [Hypotension emergency] else if sbp_num <= 110 [Low-normal SBP; watch pulse pressure (#if pp_num != none [#pp_num mmHg] else [n/a])] else [Normotensive range]],
      [Oxygen Saturation (SpO2)], [#vitals.spo2 %], [>= 96 % (room air)], [#if spo2_num == none [Not recorded] else if spo2_num < 92 [Severe hypoxemia; urgent oxygen needed] else if spo2_num < 96 [Borderline desaturation] else [Adequate arterial oxygenation]],
      [Respiratory Rate], [#vitals.rr /min], [12 - 20 /min], [#if rr_num == none [Not recorded] else if rr_num > 24 [Marked tachypnea] else if rr_num > 20 [Mild tachypnea] else [Normal ventilatory rate]],
      [Anthropometry (Wt / Ht)], [#vitals.weight kg / #vitals.height cm], [BMI #bmi_text], [Baseline body mass for fluid & clinical context],
    )
    #v(4pt)
    *Detailed Vital-Sign Narrative:* #if t_num != none or hr_num != none [
      At this check-in, the patient recorded #if t_num != none [a body temperature of *#vitals.temp C*] else [no recorded temperature] and #if hr_num != none [a resting pulse of *#vitals.hr bpm*] else [no recorded pulse]. #if sbp_num != none [Arterial blood pressure measured *#vitals.bp mmHg*#if pp_num != none [ (pulse pressure *#pp_num mmHg*; in febrile illnesses such as dengue, narrowing of pulse pressure toward <= 20 mmHg signals early capillary leak and impending shock)]. ]#if spo2_num != none [Peripheral oxygen saturation is *#vitals.spo2%* on room air with a respiratory rate of *#vitals.rr /min*. ]Together, these bedside vitals yield an aggregate *NEWS2 score of #news2_score*.
    ] else [
      Vital sign measurements were not entered for this session (NEWS2 = #news2_score). Recording temperature, pulse, blood pressure, SpO2, and respiratory rate is recommended for complete acuity grading.
    ]
  ]

  // Section V: Detailed Laboratory Hematology & Chemistry Report
  section_heading("V", "Laboratory Hematology & Metabolic Assay Report", "HUMAN-VERIFIED LAB PANEL")
  let hb_s = lab_status("hb", labs.hb)
  let plt_s = lab_status("plt", labs.plt)
  let wbc_s = lab_status("wbc", labs.wbc)
  let glu_s = lab_status("glu", labs.glucose)
  let hb_n = parse_num(labs.hb)
  let plt_n = parse_num(labs.plt)
  let wbc_n = parse_num(labs.wbc)
  let glu_n = parse_num(labs.glucose)
  let lab_rows = (
    ([Hemoglobin (Hb)], [#labs.hb g/dL], [12.0 - 17.0 g/dL], [< 10.0 g/dL critical], hb_s),
    ([Platelet Count (PLT)], [#labs.plt /uL], [150,000 - 450,000 /uL], [< 100,000 /uL urgent], plt_s),
    ([White Blood Cell (WBC)], [#labs.wbc /uL], [4,000 - 11,000 /uL], [< 4,000 or > 15,000 /uL], wbc_s),
    ([Blood Glucose (GDS)], [#labs.glucose mg/dL], [70 - 139 mg/dL], [< 70 or >= 250 mg/dL], glu_s),
  )
  block(breakable: false)[
    #table(
      columns: (1.28fr, 0.88fr, 1.28fr, 1.12fr, 0.88fr),
      inset: (x: 5pt, y: 4.5pt),
      stroke: (x: none, y: 0.5pt + nm_hair),
      fill: (_, row) => if row == 0 { nm_soft } else { lab_rows.at(row - 1).at(4).at(2) },
      [*Laboratory Assay*], [*Verified Value*], [*Adult Reference*], [*Triage Alert Gate*], [*Status*],
      ..lab_rows.map(r => (
        text(weight: "semibold", fill: nm_navy)[#r.at(0)],
        text(weight: "bold")[#r.at(1)],
        r.at(2),
        r.at(3),
        text(size: 7.6pt, weight: "bold", fill: r.at(4).at(1))[#r.at(4).at(0)],
      )).flatten(),
    )
  ]
  v(6pt)
  block(breakable: false)[
    #text(weight: "bold", fill: nm_navy)[Detailed Clinical Interpretation of Verified Laboratory Parameters:]
    #v(3pt)
    - *Platelets (#labs.plt /uL — #plt_s.at(0)):* #if plt_n == none [No platelet measurement was attached to this check-in. If persistent fever lasts >= 3 days, a baseline Complete Blood Count is strongly recommended to screen for early thrombocytopenia.] else if plt_n < 100000 [Platelets regulate primary hemostasis by forming microvascular plugs. The verified value of *#labs.plt /uL* sits well below both the normal adult lower limit (150,000 /uL) and the 100,000 /uL urgent triage gate, indicating marked thrombocytopenia with heightened risk of mucocutaneous bleeding (petechiae, epistaxis, gum bleeding) and close correlation with acute dengue or systemic viral marrow suppression.] else if plt_n < 150000 [Mildly reduced below the adult reference floor (150,000 /uL). Repeat serial CBC testing every 12–24 hours is advised to verify whether platelet counts are stabilizing or continuing to decline.] else [Platelet count (*#labs.plt /uL*) lies within normal hemostatic limits (150,000–450,000 /uL), suggesting preserved primary clotting capacity at the time of sampling.]
    - *White Blood Cells (#labs.wbc /uL — #wbc_s.at(0)):* #if wbc_n == none [No total leukocyte count was recorded. Total WBC helps differentiate viral bone-marrow suppression from acute bacterial leukocytosis.] else if wbc_n < 4000 [Leukocytes coordinate innate and adaptive immune defense. A verified count of *#labs.wbc /uL* falls below 4,000 /uL (leukopenia), a classic early hematologic signature of acute viral infections—most notably dengue—especially when accompanied by falling platelets and high fever.] else if wbc_n > 15000 [Total WBC (*#labs.wbc /uL*) exceeds 15,000 /uL (marked leukocytosis), warranting prompt clinical evaluation for acute bacterial sepsis, pneumonia, or localized suppurative infection.] else [Total leukocyte count (*#labs.wbc /uL*) remains within normal adult bounds (4,000–11,000 /uL), showing neither overt leukopenia nor bacterial leukocytosis.]
    - *Hemoglobin (#labs.hb g/dL — #hb_s.at(0)):* #if hb_n == none [No hemoglobin value was recorded; baseline Hb helps detect both anemia and dengue-related hemoconcentration.] else if hb_n < 10.0 [Hemoglobin is below the 10.0 g/dL critical threshold (*#labs.hb g/dL*), reflecting reduced oxygen-carrying capacity that requires urgent evaluation for occult bleeding, hemolysis, or severe anemia.] else if hb_n < 12.0 [Mildly below adult reference (*#labs.hb g/dL*); correlate with baseline nutritional status, menstrual/GI history, and hydration.] else [Hemoglobin (*#labs.hb g/dL*) indicates preserved baseline oxygen transport without acute anemia. Clinicians should still compare serial Hb/hematocrit values over time, as a rising trend (>= 10–20% above baseline) during fever can signal plasma leakage and hemoconcentration.]
    - *Blood Glucose (#labs.glucose mg/dL — #glu_s.at(0)):* #if glu_n == none [No random or fasting blood glucose reading was recorded.] else if glu_n < 70 [Verified glucose (*#labs.glucose mg/dL*) is in the hypoglycemic zone (< 70 mg/dL), risking neuroglycopenic symptoms (confusion, diaphoresis, syncope) and requiring immediate glucose replenishment.] else if glu_n >= 250 [Verified glucose (*#labs.glucose mg/dL*) reaches the >= 250 mg/dL urgent hyperglycemia gate; assess urgently for dehydration, ketonuria, or diabetic ketoacidosis.] else [Random blood glucose (*#labs.glucose mg/dL*) is within stable non-critical limits, showing no immediate glycemic emergency.]
  ]
  v(5pt)
  block(
    width: 100%,
    breakable: true,
    stroke: (top: 0.5pt + nm_hair, bottom: 0.5pt + nm_hair),
    inset: (y: 5pt),
    [
      #text(size: 7.3pt, weight: "bold", tracking: 0.6pt, fill: nm_muted)[VERBATIM OCR SOURCE TRANSCRIPT (HUMAN-VERIFIED BEFORE SCORING)]\
      #v(2pt)
      #text(font: ("Consolas", "DejaVu Sans Mono"), size: 8.1pt, fill: nm_ink)[#ocr_excerpt]
    ],
  )

  // Section VI: Longitudinal 48-Hour Deterioration Trajectory
  if history_rows.len() > 0 [
    #section_heading("VI", "Longitudinal 48-Hour Deterioration Trajectory", "SERIAL CHECK-IN LOG")
    #block(breakable: false)[
      #table(
        columns: (1.3fr, 0.9fr, 0.9fr, 0.85fr, 1.1fr),
        inset: (x: 6pt, y: 4.5pt),
        stroke: (x: none, y: 0.5pt + nm_hair),
        fill: (_, row) => if row == 0 { nm_soft } else { none },
        [*Check-In Timestamp*], [*Temperature*], [*Pulse Rate*], [*SpO2*], [*Platelets*],
        ..history_rows.flatten(),
      )
      #v(4pt)
      #if history_rows.len() >= 2 [
        #let r0 = history_rows.at(0)
        #let r1 = history_rows.at(history_rows.len() - 1)
        #let t0 = parse_num(r0.at(1))
        #let t1 = parse_num(r1.at(1))
        #let hr0 = parse_num(r0.at(2))
        #let hr1 = parse_num(r1.at(2))
        #let p0 = parse_num(r0.at(4))
        #let p1 = parse_num(r1.at(4))
        *Trajectory Interpretation:* Across #history_rows.len() recorded check-ins (#r0.at(0) to #r1.at(0)), #if t0 != none and t1 != none [temperature shifted from #r0.at(1) to #r1.at(1) (#if t1 > t0 [+]#calc.round(t1 - t0, digits: 1) C), ]#if hr0 != none and hr1 != none [pulse changed from #r0.at(2) to #r1.at(2) (#if hr1 > hr0 [+]#calc.round(hr1 - hr0) bpm), ]#if p0 != none and p1 != none and p0 > 0 [and platelets moved from #r0.at(4) to #r1.at(4) (#calc.round((p1 - p0) / p0 * 100, digits: 1)%). ]Tracking this 48-hour directional slope detects progressive clinical deterioration before a patient experiences abrupt hemodynamic collapse.
      ] else [
        Single check-in recorded (*#history_rows.at(0).at(0)*). Add follow-up measurements over 24–48 hours to track vital and hematologic velocity.
      ]
    ]
  ]

  // Section VII: Descriptive Pre-Consultation Actionability
  let sec_action = if history_rows.len() > 0 { "VII" } else { "VI" }
  let sec_scope = if history_rows.len() > 0 { "VIII" } else { "VII" }
  section_heading(sec_action, "Pre-Consultation Guidance & Clinician Handover Checklist", "CLINICAL ACTIONABILITY")
  [
    - *Direct Emergency & Outpatient Triage Handover:* Present this printed or offline-exported summary immediately to the receiving ER triage nurse or primary-care physician so symptom chronology, NEWS2 vital progression, and verified lab numbers can be acted on without repeating intake delays.
    - *Medication & Bleeding Safety Precaution:* #if plt_n != none and plt_n < 150000 [Because platelet count is below normal (*#labs.plt /uL*), strictly avoid aspirin, ibuprofen, diclofenac, naproxen, or other NSAIDs as well as intramuscular injections prior to physician review, since platelet inhibition increases mucosal and gastrointestinal hemorrhage risk; discuss paracetamol/acetaminophen with the clinician for fever control if no hepatic contraindication exists.] else [Bring a complete list of all antipyretics, analgesics, antibiotics, and chronic daily medications taken over the past 72 hours so the reviewing physician can verify safe dosing and interactions.]
    - *Serial Monitoring & Red-Flag Return Criteria:* Maintain oral hydration as tolerated and monitor closely for critical warning signs requiring immediate emergency escalation—specifically persistent vomiting, severe or worsening abdominal pain, lethargy or restlessness, postural dizziness, cold clammy extremities, decreased urine output, or any mucosal bleeding (gum bleed, nosebleed, dark stools)—while repeating Complete Blood Count (Hb, hematocrit, platelets) as ordered.
  ]

  // Section VIII: Evidence, Calibration & Methodological Boundaries
  section_heading(sec_scope, "Clinical Scope, Calibration Evidence & Methodological Boundaries", "EVIDENCE & LIMITATIONS")
  [
    *Intended Clinical Role:* NavaMedicus functions strictly as an offline pre-consultation triage and laboratory red-flag prioritization aid (`connect-src 'self'`, zero external telemetry). It does not issue a medical diagnosis, prescribe therapy, or replace physical examination by a licensed physician.

    *Empirical Validation & Calibration Summary:* The closed-set symptom classifier (`69.74 KB` L2 Multinomial Logistic Regression) was trained after removing `93.87%` exact duplicate rows (`4,961 -> 304` unique profiles across `41` conditions). Under 2-symptom noisy evaluation, entropy-guided active questioning raises Top-1 accuracy from `58.55%` to `78.62%` (`90.46%` Top-3 recall). Deterministic NEWS2 vital gating was audited on `199` real emergency department stays from MIMIC-IV-ED Demo v2.2 (`85.7%` hospital admission rate when `NEWS2 >= 3` vs. `60.5%` when `< 3`), and laboratory red-flag rules were audited on `1,018` real clinical dengue records from Mendeley Data (`89.53%` sensitivity, `98.75%` specificity, `99.36%` positive predictive value).

    *Known Failure Modes & Exclusion Criteria:* Because the symptom model is bounded to `41` curated conditions and optical character recognition can misread low-contrast thermal slips, all extracted numeric lab values require direct human confirmation prior to interpretation. Patients experiencing severe dyspnea, chest pain, altered mental status, active hemorrhage, or pregnancy-related emergencies must seek immediate emergency care regardless of model output.
  ]

  v(14pt)
  block(breakable: false)[
    #grid(
      columns: (1fr, 1fr),
      gutter: 28pt,
      [
        #text(size: 7.5pt, weight: "bold", tracking: 0.6pt, fill: nm_muted)[REVIEWING PHYSICIAN NAME & STAMP]\
        #v(38pt)
        #line(length: 100%, stroke: 0.6pt + nm_rule)
      ],
      [
        #text(size: 7.5pt, weight: "bold", tracking: 0.6pt, fill: nm_muted)[DATE / TIME / CLINICIAN SIGNATURE]\
        #v(38pt)
        #line(length: 100%, stroke: 0.6pt + nm_rule)
      ],
    )
  ]
}

#triage_report()
