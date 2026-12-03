// NavaMedicus Clinical Pre-Consultation Handover Report (Typst 0.15.1)
// Compile directly: typst compile --root . report/main.typ

#let nm_navy = rgb("#103048")
#let nm_teal = rgb("#146E74")
#let nm_ink = rgb("#1D1D1F")
#let nm_muted = rgb("#52606D")
#let nm_rule = rgb("#D2D2D7")
#let nm_soft = rgb("#F5F5F7")

#set page(
  paper: "a4",
  margin: (top: 18mm, bottom: 18mm, left: 20mm, right: 20mm),
  header: context {
    if counter(page).get().first() > 1 [
      #set text(size: 8pt, fill: nm_muted)
      #grid(
        columns: (1fr, auto),
        [NavaMedicus - Offline Clinical Triage Handover],
        [Page #counter(page).display()],
      )
      #line(length: 100%, stroke: 0.5pt + nm_rule)
    ]
  },
  footer: context [
    #set text(size: 8pt, fill: nm_muted)
    #line(length: 100%, stroke: 0.5pt + nm_rule)
    #v(2pt)
    #grid(
      columns: (1fr, auto),
      [NavaMedicus · _Salus ubique, sine rete._ · Offline Pre-Consultation Aid (Not a Diagnosis)],
      [Page #counter(page).display() of #counter(page).final().first()],
    )
  ],
)

#set text(
  font: ("Segoe UI", "Arial"),
  size: 9.5pt,
  fill: nm_ink,
  hyphenate: true,
)
#set par(leading: 0.58em, justify: false)

// Break ultra-long unbroken tokens safely inside margins without clipping glyph descenders
#show regex("[^\\s]{24,}"): it => {
  let chars = it.text.clusters()
  chars.chunks(16).map(c => c.join()).join(sym.zws)
}

#let triage_report(
  generated_at: "2026-12-03 15:20 WIB",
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
    "Severe thrombocytopenia: Platelets 82,000 /uL (< 100,000 /uL threshold)",
    "Leukopenia: WBC 3,400 /uL (< 4,000 /uL threshold)",
    "NEWS2 aggregate vital score = 4 (pyrexia + tachycardia)",
  ),
  history_rows: (
    ("Dec 2, 16:00", "38.1 C", "92 bpm", "98%", "138000 /uL"),
    ("Dec 3, 15:00", "39.2 C", "108 bpm", "97%", "82000 /uL"),
  ),
  ocr_excerpt: "Hemoglobin (Hb): 12.4 g/dL | Trombosit (PLT): 82.000 /uL | Leukosit (WBC): 3.400 /uL | Glukosa (GDS): 104 mg/dL",
  abstained: false,
) = {
  let tier_bg = if urgency_tier.contains("URGENT") { rgb("#FEF2F2") } else if urgency_tier.contains("PROMPT") { rgb("#FFFBEB") } else { rgb("#ECFDF5") }
  let tier_fg = if urgency_tier.contains("URGENT") { rgb("#B91C1C") } else if urgency_tier.contains("PROMPT") { rgb("#B45309") } else { rgb("#15803D") }

  block(
    width: 100%,
    inset: (bottom: 8pt),
    stroke: (bottom: 1.6pt + nm_navy),
    grid(
      columns: (auto, 1fr, auto),
      gutter: 10pt,
      align: horizon,
      image("../assets/logo-mark-128.webp", width: 30pt),
      [
        #text(size: 15pt, weight: "bold", fill: nm_navy)[Nava]#text(size: 15pt, weight: "bold", fill: nm_teal)[Medicus]
        #h(6pt)
        #text(size: 8.5pt, style: "italic", fill: nm_muted)[Salus ubique, sine rete.]
        \
        #text(size: 8pt, weight: "bold", tracking: 0.7pt, fill: nm_navy)[PRE-CONSULTATION CLINICAL HANDOVER]
      ],
      align(right)[
        #text(size: 8pt, fill: nm_muted)[Generated locally (0 B transmitted)]\
        #text(size: 9pt, weight: "bold", fill: nm_navy)[#generated_at]\
        #text(size: 7.8pt, fill: nm_muted)[#mode_label]
      ],
    ),
  )

  v(8pt)

  block(
    width: 100%,
    fill: tier_bg,
    stroke: (left: 4pt + tier_fg, rest: 0.6pt + nm_rule),
    radius: 4pt,
    inset: 9pt,
    grid(
      columns: (1fr, auto),
      gutter: 10pt,
      align: horizon,
      [
        #text(size: 7.5pt, weight: "bold", tracking: 0.6pt, fill: tier_fg)[RECOMMENDED TRIAGE PRIORITY]\
        #text(size: 12.5pt, weight: "bold", fill: tier_fg)[#urgency_tier]
      ],
      align(right)[
        #text(size: 9pt, weight: "bold", fill: nm_navy)[NEWS2 Score: #news2_score]\
        #text(size: 8.5pt, fill: nm_ink)[BMI: #bmi_text]
      ],
    ),
  )

  v(9pt)

  text(size: 10pt, weight: "bold", fill: nm_navy)[1. Presenting Complaint & Symptom Screening]
  v(3pt)
  block(
    width: 100%,
    breakable: true,
    fill: nm_soft,
    radius: 4pt,
    inset: 9pt,
    [
      #text(size: 8pt, weight: "bold", fill: nm_teal)[FREE-TEXT COMPLAINT]\
      #complaint_text
      #v(5pt)
      #text(size: 8pt, weight: "bold", fill: nm_teal)[RECORDED STRUCTURED SYMPTOMS]\
      #symptoms
      #if nlp_summary != "" [
        #v(5pt)
        #text(size: 8pt, weight: "bold", fill: nm_teal)[TIER 2 TF-IDF NLP HINT]\
        #nlp_summary
      ]
    ],
  )

  v(9pt)

  grid(
    columns: (1fr, 1fr),
    gutter: 12pt,
    [
      #text(size: 10pt, weight: "bold", fill: nm_navy)[2. Vital Signs (WHO / NEWS2)]
      #v(3pt)
      #table(
        columns: (1.15fr, 0.95fr, 1fr),
        inset: (x: 5pt, y: 4pt),
        stroke: (x: none, y: 0.5pt + nm_rule),
        fill: (_, row) => if row == 0 { nm_soft } else { none },
        [*Parameter*], [*Measured*], [*Reference*],
        [Temp], [#vitals.temp C], [36.1 - 37.8 C],
        [Pulse (HR)], [#vitals.hr bpm], [51 - 90 bpm],
        [BP], [#vitals.bp mmHg], [111 - 139 sys],
        [SpO2], [#vitals.spo2 %], [>= 96 %],
        [Resp. Rate], [#vitals.rr /min], [12 - 20 /min],
        [Wt / Ht], [#vitals.weight kg / #vitals.height cm], [BMI #bmi_text],
      )
    ],
    [
      #text(size: 10pt, weight: "bold", fill: nm_navy)[3. Verified Lab Results]
      #v(3pt)
      #table(
        columns: (1.15fr, 0.9fr, 1.05fr),
        inset: (x: 5pt, y: 4pt),
        stroke: (x: none, y: 0.5pt + nm_rule),
        fill: (_, row) => if row == 0 { nm_soft } else { none },
        [*Assay*], [*Verified*], [*Alert Gate*],
        [Hemoglobin], [#labs.hb g/dL], [< 10.0 critical],
        [Platelets], [#labs.plt /uL], [< 100k urgent],
        [WBC], [#labs.wbc /uL], [< 4k or > 15k],
        [Glucose], [#labs.glucose mg/dL], [< 70 or >= 250],
      )
    ],
  )

  v(9pt)

  grid(
    columns: (1.15fr, 0.85fr),
    gutter: 12pt,
    [
      #text(size: 10pt, weight: "bold", fill: nm_navy)[4. Clinical Red Flags & 48h Velocity]
      #v(3pt)
      #block(
        width: 100%,
        breakable: true,
        stroke: 0.6pt + nm_rule,
        radius: 4pt,
        inset: 8pt,
        if triggers.len() == 0 [
          No acute vital, lab, or 48h deterioration alerts triggered.
        ] else [
          #for item in triggers [
            - #item
          ]
        ],
      )
    ],
    [
      #text(size: 10pt, weight: "bold", fill: nm_navy)[5. Differential Screening]
      #v(3pt)
      #block(
        width: 100%,
        breakable: true,
        stroke: 0.6pt + nm_rule,
        radius: 4pt,
        inset: 8pt,
        if abstained [
          *Honest Abstention Active:* Input symptoms are too sparse or ambiguous for differential ranking. Evaluate clinically.
        ] else [
          #for (cond, prob) in differentials [
            #grid(
              columns: (1fr, auto),
              [*#cond*],
              [#prob],
            )
            #v(2pt)
          ]
        ],
      )
    ],
  )

  if history_rows.len() > 0 [
    #v(9pt)
    #text(size: 10pt, weight: "bold", fill: nm_navy)[6. 48-Hour Trajectory Log (Local Check-Ins)]
    #v(3pt)
    #table(
      columns: (1.2fr, 0.9fr, 0.9fr, 0.8fr, 1fr),
      inset: (x: 5pt, y: 4pt),
      stroke: (x: none, y: 0.5pt + nm_rule),
      fill: (_, row) => if row == 0 { nm_soft } else { none },
      [*Timestamp*], [*Temp*], [*Pulse*], [*SpO2*], [*Platelets*],
      ..history_rows.flatten(),
    )
  ]

  v(9pt)

  text(size: 10pt, weight: "bold", fill: nm_navy)[7. Verbatim Lab OCR Transcript (Human-Verified)]
  v(3pt)
  block(
    width: 100%,
    breakable: true,
    fill: nm_soft,
    stroke: 0.6pt + nm_rule,
    radius: 4pt,
    inset: 8pt,
    [
      #set text(size: 8.5pt, fill: nm_ink)
      #ocr_excerpt
    ],
  )

  v(9pt)

  block(
    width: 100%,
    breakable: true,
    stroke: (left: 2.5pt + nm_teal),
    inset: (left: 8pt, y: 4pt),
    text(size: 8pt, fill: nm_muted)[
      *Clinical Honesty Notice:* Generated 100% locally in-browser (`connect-src 'self'`) for pre-consultation prioritization. Differential screening uses a deduplicated closed-set model (41 conditions) and cannot rule out urgent diagnoses outside its training scope.
    ],
  )

  v(10pt)
  grid(
    columns: (1fr, 1fr),
    gutter: 20pt,
    [Reviewed by clinician: #box(width: 1fr, line(length: 100%, stroke: 0.5pt + nm_rule))],
    [Date / Time / Signature: #box(width: 1fr, line(length: 100%, stroke: 0.5pt + nm_rule))],
  )
}

#triage_report()
