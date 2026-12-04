// NavaMedicus Offline Browser PDF 1.4 Generator (Zero External Libraries)
// ponytail: renders A4 pages via native Canvas (Candara) into a minimal PDF 1.4 Blob;
// ceiling: rasterized pages are non-selectable for Ctrl+F (swap to pdf-lib + TTF if text selection is needed).

const PAGE_W = 1240; // A4 @ 150 DPI
const PAGE_H = 1754;
const ML = 118; // ~20mm
const MR = 118;
const CW = PAGE_W - ML - MR;
const BODY_TOP = 202;
const BODY_MAX_Y = 1625;
const FONT_SANS = '"Candara", "Calibri", "Arial", sans-serif';
const FONT_MONO = '"Consolas", "DejaVu Sans Mono", monospace';

const C_NAVY = "#103048";
const C_TEAL = "#146E74";
const C_INK = "#182026";
const C_MUTED = "#52606D";
const C_RULE = "#CBD5E1";
const C_HAIR = "#E2E8F0";
const C_SOFT = "#F8FAFC";

function numOrNull(s) {
  const m = String(s ?? "").trim().replaceAll(",", "").match(/([0-9]+(?:\.[0-9]+)?)/);
  return m ? Number(m[1]) : null;
}

function labMeta(kind, valStr) {
  const v = numOrNull(valStr);
  if (v === null) return { label: "NOT RECORDED", fg: C_MUTED, bg: null };
  if (kind === "hb") {
    if (v < 10) return { label: "CRITICAL LOW", fg: "#B91C1C", bg: "#FEF2F2" };
    if (v < 12) return { label: "LOW", fg: "#B45309", bg: "#FFFBEB" };
    return { label: "WITHIN RANGE", fg: "#15803D", bg: null };
  }
  if (kind === "plt") {
    if (v < 100000) return { label: "URGENT LOW", fg: "#B91C1C", bg: "#FEF2F2" };
    if (v < 150000) return { label: "LOW", fg: "#B45309", bg: "#FFFBEB" };
    return { label: "WITHIN RANGE", fg: "#15803D", bg: null };
  }
  if (kind === "wbc") {
    if (v < 4000) return { label: "LEUKOPENIA", fg: "#B45309", bg: "#FFFBEB" };
    if (v > 15000) return { label: "LEUKOCYTOSIS", fg: "#B45309", bg: "#FFFBEB" };
    return { label: "WITHIN RANGE", fg: "#15803D", bg: null };
  }
  if (v < 70) return { label: "HYPOGLYCEMIA", fg: "#B91C1C", bg: "#FEF2F2" };
  if (v >= 250) return { label: "HYPERGLYCEMIA", fg: "#B91C1C", bg: "#FEF2F2" };
  if (v >= 140) return { label: "ELEVATED", fg: "#B45309", bg: "#FFFBEB" };
  return { label: "WITHIN RANGE", fg: "#15803D", bg: null };
}

function conditionExplanation(name, isTop) {
  const k = String(name || "").toLowerCase();
  if (k.includes("dengue")) return "Acute mosquito-borne viral illness marked by high fever, retro-orbital/joint pain, petechiae, leukopenia, and thrombocytopenia; monitor closely for plasma leakage or bleeding.";
  if (k.includes("typhoid")) return "Systemic enteric fever (Salmonella Typhi) causing sustained fever, malaise, and GI discomfort; overlaps early dengue clinically and requires serology/culture.";
  if (k.includes("malaria")) return "Vector-borne febrile infection marked by cyclical fever, chills, headache, and potential thrombocytopenia; requires rapid diagnostic test or blood smear.";
  if (k.includes("pneumonia")) return "Lower respiratory tract infection affecting alveolar gas exchange; correlate with respiratory rate, SpO2, cough, and chest exam.";
  if (k.includes("gastroenteritis") || k.includes("gerd") || k.includes("ulcer")) return "Gastrointestinal mucosal or motility syndrome; evaluate hydration, persistent vomiting, abdominal guarding, or bleeding.";
  if (k.includes("diabetes") || k.includes("hypoglycemia")) return "Metabolic glycemic disorder; correlate directly with capillary/venous glucose, hydration, and ketonuria.";
  if (k.includes("hypertension")) return "Elevated arterial pressure; assess serial BP readings alongside headache, chest pain, or end-organ red flags.";
  return isTop
    ? "Primary statistical match within the 41-condition symptom profile; correlate directly with focused physical exam and confirmatory diagnostics."
    : "Secondary differential sharing overlapping symptom features; retain on differential until ruled out clinically.";
}

function formatSym(s) {
  return String(s || "").replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function loadLogo() {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "./assets/logo-mark-128.webp";
  });
}

function wrapTokens(ctx, tokens, maxW) {
  const lines = [];
  let line = [];
  let w = 0;
  for (const tok of tokens) {
    ctx.font = tok.font;
    const tw = ctx.measureText(tok.text).width;
    const spaceW = line.length ? ctx.measureText(" ").width : 0;
    if (line.length && w + spaceW + tw > maxW) {
      lines.push(line);
      line = [tok];
      w = tw;
    } else {
      line.push(tok);
      w += spaceW + tw;
    }
  }
  if (line.length) lines.push(line);
  return lines;
}

function tokenizeRuns(runs, fontPx) {
  const tokens = [];
  for (const r of runs) {
    const font = `${r.bold ? "700" : "400"} ${r.size || fontPx}px ${r.mono ? FONT_MONO : FONT_SANS}`;
    const words = String(r.text || "").split(/\s+/).filter(Boolean);
    for (const word of words) {
      tokens.push({ text: word, font, color: r.color || C_INK });
    }
  }
  return tokens;
}

function buildPdfBytesFromCanvases(canvases) {
  const enc = new TextEncoder();
  const chunks = [];
  let byteLen = 0;
  const pushStr = (s) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b) => {
    chunks.push(b);
    byteLen += b.length;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
  const offsets = [0];
  const pageCount = canvases.length;
  const kids = [];
  for (let i = 0; i < pageCount; i++) kids.push(`${3 + i * 3} 0 R`);

  offsets.push(byteLen);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  offsets.push(byteLen);
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pageCount} >>\nendobj\n`);

  for (let i = 0; i < pageCount; i++) {
    const pObj = 3 + i * 3;
    const iObj = pObj + 1;
    const cObj = pObj + 2;
    const b64 = canvases[i].toDataURL("image/jpeg", 0.9).split(",")[1];
    const raw = atob(b64);
    const imgBytes = new Uint8Array(raw.length);
    for (let k = 0; k < raw.length; k++) imgBytes[k] = raw.charCodeAt(k);
    const streamStr = `q 595.28 0 0 841.89 0 0 cm /Im0 Do Q\n`;

    offsets.push(byteLen);
    pushStr(`${pObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${iObj} 0 R >> >> /Contents ${cObj} 0 R >>\nendobj\n`);
    offsets.push(byteLen);
    pushStr(`${iObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${PAGE_W} /Height ${PAGE_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`);
    pushBytes(imgBytes);
    pushStr("\nendstream\nendobj\n");
    offsets.push(byteLen);
    pushStr(`${cObj} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream\nendobj\n`);
  }

  const xrefStart = byteLen;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);
  return new Blob(chunks, { type: "application/pdf" });
}

export async function buildClinicalReportPdfBlob(assessment, appMeta = {}) {
  const a = assessment || {};
  const logoImg = await loadLogo();
  const pages = [];
  let ctx = null;
  let y = BODY_TOP;

  function startPage() {
    const c = document.createElement("canvas");
    c.width = PAGE_W;
    c.height = PAGE_H;
    ctx = c.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.textBaseline = "alphabetic";

    // Repeating NavaMedicus letterhead on every page
    if (logoImg) ctx.drawImage(logoImg, ML, 56, 64, 64);
    const tx = logoImg ? ML + 84 : ML;
    ctx.font = `700 32px ${FONT_SANS}`;
    ctx.fillStyle = C_NAVY;
    ctx.fillText("Nava", tx, 86);
    const nw = ctx.measureText("Nava").width;
    ctx.fillStyle = C_TEAL;
    ctx.fillText("Medicus", tx + nw, 86);
    const mw = ctx.measureText("Medicus").width;

    ctx.font = `italic 400 19px ${FONT_SANS}`;
    ctx.fillStyle = C_MUTED;
    ctx.fillText("Salus ubique, sine rete.", tx + nw + mw + 16, 86);

    ctx.font = `700 16px ${FONT_SANS}`;
    ctx.fillStyle = C_NAVY;
    ctx.fillText("PRE-CONSULTATION CLINICAL & LABORATORY REPORT", tx, 114);

    ctx.strokeStyle = C_NAVY;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(ML, 138);
    ctx.lineTo(PAGE_W - MR, 138);
    ctx.stroke();

    pages.push(c);
    y = BODY_TOP;
  }

  function ensureSpace(px) {
    if (y + px > BODY_MAX_Y) startPage();
  }

  function drawRuns(runs, x, maxW, fontPx = 19, lineH = 29, justify = true) {
    const tokens = tokenizeRuns(runs, fontPx);
    const lines = wrapTokens(ctx, tokens, maxW);
    for (let li = 0; li < lines.length; li++) {
      ensureSpace(lineH);
      const line = lines[li];
      const isLast = li === lines.length - 1;
      let totalW = 0;
      for (const tok of line) {
        ctx.font = tok.font;
        totalW += ctx.measureText(tok.text).width;
      }
      const gap = justify && !isLast && line.length > 1
        ? Math.min(18, (maxW - totalW) / (line.length - 1))
        : 6.5;
      let cx = x;
      for (const tok of line) {
        ctx.font = tok.font;
        ctx.fillStyle = tok.color;
        ctx.fillText(tok.text, cx, y);
        cx += ctx.measureText(tok.text).width + gap;
      }
      y += lineH;
    }
  }

  function drawBullet(lead, bodyRuns) {
    const tokens = tokenizeRuns([{ text: `${lead} `, bold: true, color: C_NAVY }, ...bodyRuns], 18.5);
    const lines = wrapTokens(ctx, tokens, CW - 36);
    ensureSpace(Math.min(lines.length, 3) * 28);
    ctx.fillStyle = C_TEAL;
    ctx.fillRect(ML + 8, y - 13, 9, 9);
    for (let li = 0; li < lines.length; li++) {
      ensureSpace(28);
      const line = lines[li];
      const isLast = li === lines.length - 1;
      let totalW = 0;
      for (const tok of line) {
        ctx.font = tok.font;
        totalW += ctx.measureText(tok.text).width;
      }
      const maxW = CW - 36;
      const gap = !isLast && line.length > 1 ? Math.min(18, (maxW - totalW) / (line.length - 1)) : 6.2;
      let cx = ML + 34;
      for (const tok of line) {
        ctx.font = tok.font;
        ctx.fillStyle = tok.color;
        ctx.fillText(tok.text, cx, y);
        cx += ctx.measureText(tok.text).width + gap;
      }
      y += 28;
    }
    y += 8;
  }

  function sectionHeading(numeral, title, kicker) {
    ensureSpace(88);
    y += 14;
    ctx.font = `700 14.5px ${FONT_SANS}`;
    ctx.fillStyle = C_TEAL;
    ctx.fillText(kicker, ML, y);
    y += 24;
    ctx.font = `700 24px ${FONT_SANS}`;
    ctx.fillStyle = C_NAVY;
    ctx.fillText(`${numeral}. ${title}`, ML, y);
    y += 10;
    ctx.strokeStyle = C_NAVY;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ML, y);
    ctx.lineTo(PAGE_W - MR, y);
    ctx.stroke();
    y += 26;
  }

  function drawTable(colFracs, headers, rows, keepTogether = true) {
    const sum = colFracs.reduce((acc, v) => acc + v, 0);
    const colW = colFracs.map((f) => (f / sum) * CW);

    const measureCellLines = (cell, w, isHead) => {
      const txt = typeof cell === "object" ? cell.text : String(cell ?? "");
      const bold = isHead || (typeof cell === "object" && cell.bold);
      const sz = typeof cell === "object" && cell.size ? cell.size : 17.5;
      const tokens = tokenizeRuns([{ text: txt, bold, size: sz }], sz);
      return wrapTokens(ctx, tokens, w - 18);
    };

    const headLines = headers.map((h, i) => measureCellLines(h, colW[i], true));
    const headH = Math.max(...headLines.map((l) => l.length), 1) * 23 + 18;
    const bodyMeasured = rows.map((r) => {
      const cells = r.cells || r;
      const lines = cells.map((c, i) => measureCellLines(c, colW[i], false));
      const h = Math.max(...lines.map((l) => l.length), 1) * 23 + 18;
      return { cells, lines, h, bg: r.bg || null };
    });

    const totalH = headH + bodyMeasured.reduce((s, r) => s + r.h, 0);
    if (keepTogether && totalH < BODY_MAX_Y - BODY_TOP) ensureSpace(totalH + 10);
    else ensureSpace(headH + (bodyMeasured[0]?.h || 40));

    const drawHeaderRow = () => {
      ctx.fillStyle = C_SOFT;
      ctx.fillRect(ML, y - 18, CW, headH);
      let cx = ML;
      for (let i = 0; i < headers.length; i++) {
        let ly = y + 4;
        for (const line of headLines[i]) {
          let tx = cx + 9;
          for (const tok of line) {
            ctx.font = tok.font;
            ctx.fillStyle = C_NAVY;
            ctx.fillText(tok.text, tx, ly);
            tx += ctx.measureText(tok.text).width + 5;
          }
          ly += 23;
        }
        cx += colW[i];
      }
      y += headH - 18;
      ctx.strokeStyle = C_HAIR;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ML, y);
      ctx.lineTo(PAGE_W - MR, y);
      ctx.stroke();
      y += 18;
    };

    drawHeaderRow();
    for (const row of bodyMeasured) {
      if (y + row.h > BODY_MAX_Y) {
        startPage();
        drawHeaderRow();
      }
      if (row.bg) {
        ctx.fillStyle = row.bg;
        ctx.fillRect(ML, y - 18, CW, row.h);
      }
      let cx = ML;
      for (let i = 0; i < row.cells.length; i++) {
        const cObj = row.cells[i];
        const fg = typeof cObj === "object" && cObj.color ? cObj.color : C_INK;
        let ly = y + 4;
        for (const line of row.lines[i]) {
          let tx = cx + 9;
          for (const tok of line) {
            ctx.font = tok.font;
            ctx.fillStyle = fg;
            ctx.fillText(tok.text, tx, ly);
            tx += ctx.measureText(tok.text).width + 5;
          }
          ly += 23;
        }
        cx += colW[i];
      }
      y += row.h - 18;
      ctx.strokeStyle = C_HAIR;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ML, y);
      ctx.lineTo(PAGE_W - MR, y);
      ctx.stroke();
      y += 18;
    }
    y += 4;
  }

  // --- Compose Document ---
  startPage();

  const nowStr = new Date().toLocaleString();
  const modeLabel = appMeta.tier2Ready ? "Tier 1 (<200 KB) + Tier 2 Extensive Pack" : "Tier 1 Quick Offline Mode (<200 KB)";
  const tierLabel = a.tier === "urgent" ? "URGENT: SEEK ER CARE" : a.tier === "prompt" ? "PROMPT CLINIC VISIT" : "ROUTINE MONITOR";
  const tierColor = a.tier === "urgent" ? "#991B1B" : a.tier === "prompt" ? "#92400E" : "#166534";
  const bmiStr = a.bmi ? `${a.bmi.bmi} (${a.bmi.category})` : "n/a";
  const v = a.vitals || {};
  const l = a.labs || {};
  const bpStr = v.sbp || v.dbp ? `${v.sbp || "-"}/${v.dbp || "-"}` : "n/a";
  const symsList = (a.selectedSymptoms || []).map(formatSym).join(", ") || "None recorded";

  // Patient Identification Strip
  ctx.strokeStyle = C_RULE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(ML, y - 16);
  ctx.lineTo(PAGE_W - MR, y - 16);
  ctx.stroke();
  const idCols = [
    ["PATIENT NAME", appMeta.patientName || "Self-Check Patient (Local)", 0],
    ["AGE", appMeta.patientAge || "Not recorded", 0.34],
    ["DATE OF BIRTH", appMeta.patientDob || "Not recorded", 0.51],
    ["APP ASSESSMENT DATE", nowStr, 0.74],
  ];
  for (const [lbl, val, frac] of idCols) {
    const x = ML + frac * CW;
    ctx.font = `700 14px ${FONT_SANS}`;
    ctx.fillStyle = C_MUTED;
    ctx.fillText(lbl, x, y + 6);
    ctx.font = `700 19px ${FONT_SANS}`;
    ctx.fillStyle = C_NAVY;
    ctx.fillText(String(val).slice(0, 28), x, y + 32);
  }
  ctx.beginPath();
  ctx.moveTo(ML, y + 48);
  ctx.lineTo(PAGE_W - MR, y + 48);
  ctx.stroke();
  y += 74;

  // Section I: Reader Guide
  sectionHeading("I", "Reader Guide: Clinical Terms & App Screening Architecture", "METHODOLOGY ORIENTATION");
  drawTable(
    [1.25, 3.35],
    ["Term / Module", "Clinical Meaning & Role in This Report"],
    [
      [{ text: "NEWS2", bold: true }, "National Early Warning Score 2: a standardized physiological acuity sum (0 baseline; >= 3 in a single parameter or >= 5 total warrants urgent clinical review) calculated from body temperature, heart rate, systolic blood pressure, oxygen saturation (SpO2), and respiratory rate."],
      [{ text: "Tier 1 Model", bold: true }, "Core offline L2 Multinomial Logistic Regression (69.74 KB) over 41 curated conditions, paired with entropy-guided differential follow-up questions."],
      [{ text: "Tier 2 NLP Pack", bold: true }, `Optional offline TF-IDF semantic classifier (${modeLabel}) that screens the patient's free-text complaint independently of structured symptom chips.`],
      [{ text: "48h Velocity & Abstention", bold: true }, "Compares repeated local check-ins over time to detect clinical deterioration early. Honest Abstention withholds condition percentages when inputs are too sparse or ambiguous."],
    ],
    true
  );

  // Section II: Triage Determination
  sectionHeading("II", "Triage Determination & Patient Health Synthesis", "PRIMARY CLINICAL IMPRESSION");
  ensureSpace(140);
  ctx.font = `700 14.5px ${FONT_SANS}`;
  ctx.fillStyle = C_MUTED;
  ctx.fillText("ASSIGNED TRIAGE PRIORITY", ML, y);
  y += 30;
  ctx.font = `700 29px ${FONT_SANS}`;
  ctx.fillStyle = tierColor;
  ctx.fillText(tierLabel, ML, y);

  ctx.font = `400 18.5px ${FONT_SANS}`;
  const rightStr = `NEWS2 Score: ${a.news2?.score ?? 0}    BMI: ${bmiStr}`;
  const rw = ctx.measureText(rightStr).width;
  ctx.fillStyle = C_NAVY;
  ctx.fillText(rightStr, PAGE_W - MR - rw, y);
  y += 30;

  const reasons = a.reasons || [];
  if (reasons.length) {
    drawRuns([
      { text: "Based on the patient's submitted symptoms, physiological vital signs, and human-verified laboratory results, NavaMedicus classifies this encounter as " },
      { text: `${tierLabel}`, bold: true, color: tierColor },
      { text: ` (NEWS2 = ${a.news2?.score ?? 0}, BMI = ${bmiStr}). Escalation is driven directly by the following active clinical triggers: ${reasons.join("; ")}. Taken together, these findings reflect acute systemic physiological stress and warning signs requiring timely physician evaluation rather than routine home observation.` },
    ], ML, CW);
  } else {
    drawRuns([
      { text: `Based on the recorded intake, no acute NEWS2 physiological derangements or critical laboratory red-flag thresholds were exceeded (NEWS2 = ${a.news2?.score ?? 0}, BMI = ${bmiStr}). Current status aligns with ` },
      { text: tierLabel, bold: true, color: tierColor },
      { text: "; continue structured hydration, periodic temperature checks, and seek immediate clinical care if warning signs develop." },
    ], ML, CW);
  }

  // Section III: Condition Screening & Disease Relevance
  sectionHeading("III", "Condition Screening & Disease Relevance to Patient Data", "SYMPTOM & DIFFERENTIAL ANALYSIS");
  drawRuns([{ text: "Patient Free-Text Narrative: ", bold: true, color: C_NAVY }, { text: a.complaintText || "Not provided." }], ML, CW, 19, 28, false);
  y += 4;
  drawRuns([{ text: "Structured Symptoms Selected: ", bold: true, color: C_NAVY }, { text: symsList }], ML, CW, 19, 28, false);
  if (a.nlpSummary) {
    y += 4;
    drawRuns([{ text: "Tier 2 Free-Text NLP Screening Output: ", bold: true, color: C_NAVY }, { text: a.nlpSummary }], ML, CW, 19, 28, false);
  }
  y += 10;

  const diffs = a.topDifferentials || [];
  if (a.abstained || diffs.length === 0) {
    drawRuns([
      { text: "Honest Abstention Active: ", bold: true, color: C_NAVY },
      { text: "The endorsed symptoms are currently too sparse or non-specific to differentiate reliably across the 41 conditions in Tier 1. Condition percentages are withheld to prevent premature diagnostic anchoring; rely on Section IV (Vital Signs) and Section V (Laboratory Panel) for immediate clinical risk gating." },
    ], ML, CW);
  } else {
    drawTable(
      [1.2, 0.65, 2.75],
      ["Screened Condition", "Match", "Clinical Explanation Relative to Patient Data"],
      diffs.slice(0, 3).map((d, idx) => [
        { text: d.disease, bold: idx === 0, color: C_NAVY },
        { text: `${Math.round(d.prob * 100)}%`, bold: idx === 0 },
        conditionExplanation(d.disease, idx === 0),
      ]),
      true
    );
    const top = diffs[0];
    drawRuns([
      { text: "Why This Condition Profile Fits the Patient's Data: ", bold: true, color: C_NAVY },
      { text: `The structured symptom profile aligns primarily with ${top.disease} (${Math.round(top.prob * 100)}%)${a.nlpSummary ? `, corroborated by free-text NLP screening (${a.nlpSummary})` : ""}. Together with the physiological and laboratory parameters detailed below, this gives the receiving physician concrete pre-consultation context for confirmatory testing.` },
    ], ML, CW);
  }

  // Section IV: Physiological Vital Signs
  sectionHeading("IV", "Physiological Vital Signs & Hemodynamic Interpretation", "PHYSICAL OBSERVATION");
  const tNum = numOrNull(v.tempC);
  const hrNum = numOrNull(v.hr);
  const sbpNum = numOrNull(v.sbp);
  const dbpNum = numOrNull(v.dbp);
  const spo2Num = numOrNull(v.spo2);
  const rrNum = numOrNull(v.rr);
  const ppNum = sbpNum !== null && dbpNum !== null ? Math.round(sbpNum - dbpNum) : null;

  drawTable(
    [1.25, 1.0, 1.15, 1.9],
    ["Parameter", "Measured", "Reference Range", "Physiological Significance"],
    [
      ["Body Temperature", `${v.tempC || "n/a"} C`, "36.1 - 37.8 C", tNum === null ? "Not recorded" : tNum >= 38.5 ? "Significant pyrexia; raises metabolic & fluid demand" : tNum > 37.8 ? "Low-grade fever" : tNum < 36 ? "Hypothermia alert" : "Normothermic"],
      ["Heart Rate (Pulse)", `${v.hr || "n/a"} bpm`, "51 - 90 bpm", hrNum === null ? "Not recorded" : hrNum > 100 ? "Sinus tachycardia; monitor fever vs. hypovolemia" : hrNum > 90 ? "Mildly elevated resting pulse" : hrNum < 51 ? "Bradycardia alert" : "Normal resting rate"],
      ["Blood Pressure", `${bpStr} mmHg`, "111 - 139 systolic", sbpNum === null ? "Not recorded" : sbpNum < 90 ? "Hypotension emergency" : sbpNum <= 110 ? `Low-normal SBP; watch pulse pressure (${ppNum !== null ? `${ppNum} mmHg` : "n/a"})` : "Normotensive range"],
      ["Oxygen Saturation (SpO2)", `${v.spo2 || "n/a"} %`, ">= 96 % (room air)", spo2Num === null ? "Not recorded" : spo2Num < 92 ? "Severe hypoxemia; urgent oxygen needed" : spo2Num < 96 ? "Borderline desaturation" : "Adequate arterial oxygenation"],
      ["Respiratory Rate", `${v.rr || "n/a"} /min`, "12 - 20 /min", rrNum === null ? "Not recorded" : rrNum > 24 ? "Marked tachypnea" : rrNum > 20 ? "Mild tachypnea" : "Normal ventilatory rate"],
      ["Anthropometry (Wt / Ht)", `${v.weightKg || "n/a"} kg / ${v.heightCm || "n/a"} cm`, `BMI ${bmiStr}`, "Baseline body mass for fluid & clinical context"],
    ],
    true
  );

  if (tNum !== null || hrNum !== null || sbpNum !== null || spo2Num !== null) {
    drawRuns([
      { text: "Detailed Vital-Sign Narrative: ", bold: true, color: C_NAVY },
      { text: `At this check-in, the patient recorded ${tNum !== null ? `a body temperature of ${v.tempC} C` : "unrecorded temperature"} and ${hrNum !== null ? `a resting pulse of ${v.hr} bpm` : "unrecorded pulse"}. ${sbpNum !== null ? `Arterial blood pressure measured ${bpStr} mmHg${ppNum !== null ? ` (pulse pressure ${ppNum} mmHg; in febrile illnesses such as dengue, narrowing toward <= 20 mmHg signals early capillary leak)` : ""}. ` : ""}${spo2Num !== null ? `Peripheral oxygen saturation is ${v.spo2}% on room air with respiratory rate ${v.rr || "n/a"} /min. ` : ""}Together, these bedside vitals yield an aggregate NEWS2 score of ${a.news2?.score ?? 0}.` },
    ], ML, CW);
  } else {
    drawRuns([
      { text: "Detailed Vital-Sign Narrative: ", bold: true, color: C_NAVY },
      { text: `Vital sign measurements were not entered for this session (NEWS2 = ${a.news2?.score ?? 0}). Recording temperature, pulse, blood pressure, SpO2, and respiratory rate is recommended for complete acuity grading.` },
    ], ML, CW);
  }

  // Section V: Laboratory Panel
  sectionHeading("V", "Laboratory Hematology & Metabolic Assay Report", "HUMAN-VERIFIED LAB PANEL");
  const hbS = labMeta("hb", l.hb);
  const pltS = labMeta("plt", l.plt);
  const wbcS = labMeta("wbc", l.wbc);
  const gluS = labMeta("glu", l.glucose);
  const hbN = numOrNull(l.hb);
  const pltN = numOrNull(l.plt);
  const wbcN = numOrNull(l.wbc);
  const gluN = numOrNull(l.glucose);

  drawTable(
    [1.28, 0.88, 1.28, 1.12, 0.88],
    ["Laboratory Assay", "Verified Value", "Adult Reference", "Triage Alert Gate", "Status"],
    [
      { bg: hbS.bg, cells: [{ text: "Hemoglobin (Hb)", bold: true, color: C_NAVY }, { text: l.hb ? `${l.hb} g/dL` : "n/a", bold: true }, "12.0 - 17.0 g/dL", "< 10.0 g/dL critical", { text: hbS.label, bold: true, size: 15.5, color: hbS.fg }] },
      { bg: pltS.bg, cells: [{ text: "Platelet Count (PLT)", bold: true, color: C_NAVY }, { text: l.plt ? `${l.plt} /uL` : "n/a", bold: true }, "150,000 - 450,000 /uL", "< 100,000 /uL urgent", { text: pltS.label, bold: true, size: 15.5, color: pltS.fg }] },
      { bg: wbcS.bg, cells: [{ text: "White Blood Cell (WBC)", bold: true, color: C_NAVY }, { text: l.wbc ? `${l.wbc} /uL` : "n/a", bold: true }, "4,000 - 11,000 /uL", "< 4,000 or > 15,000 /uL", { text: wbcS.label, bold: true, size: 15.5, color: wbcS.fg }] },
      { bg: gluS.bg, cells: [{ text: "Blood Glucose (GDS)", bold: true, color: C_NAVY }, { text: l.glucose ? `${l.glucose} mg/dL` : "n/a", bold: true }, "70 - 139 mg/dL", "< 70 or >= 250 mg/dL", { text: gluS.label, bold: true, size: 15.5, color: gluS.fg }] },
    ],
    true
  );

  ensureSpace(60);
  ctx.font = `700 18.5px ${FONT_SANS}`;
  ctx.fillStyle = C_NAVY;
  ctx.fillText("Detailed Clinical Interpretation of Verified Laboratory Parameters:", ML, y + 6);
  y += 36;

  drawBullet(`Platelets (${l.plt || "n/a"} /uL — ${pltS.label}):`, [{
    text: pltN === null
      ? "No platelet measurement was attached to this check-in. If persistent fever lasts >= 3 days, a baseline Complete Blood Count is strongly recommended to screen for early thrombocytopenia."
      : pltN < 100000
      ? `Platelets regulate primary hemostasis by forming microvascular plugs. The verified value of ${l.plt} /uL sits well below both the normal adult lower limit (150,000 /uL) and the 100,000 /uL urgent triage gate, indicating marked thrombocytopenia with heightened risk of mucocutaneous bleeding (petechiae, epistaxis, gum bleeding) and close correlation with acute dengue or systemic viral marrow suppression.`
      : pltN < 150000
      ? `Mildly reduced below the adult reference floor (150,000 /uL). Repeat serial CBC testing every 12-24 hours is advised to verify whether platelet counts stabilize or continue declining.`
      : `Platelet count (${l.plt} /uL) lies within normal hemostatic limits (150,000-450,000 /uL), suggesting preserved primary clotting capacity at the time of sampling.`,
  }]);
  drawBullet(`White Blood Cells (${l.wbc || "n/a"} /uL — ${wbcS.label}):`, [{
    text: wbcN === null
      ? "No total leukocyte count was recorded. Total WBC helps differentiate viral bone-marrow suppression from acute bacterial leukocytosis."
      : wbcN < 4000
      ? `Leukocytes coordinate innate and adaptive immune defense. A verified count of ${l.wbc} /uL falls below 4,000 /uL (leukopenia), a classic early hematologic signature of acute viral infections—most notably dengue—especially when accompanied by falling platelets and high fever.`
      : wbcN > 15000
      ? `Total WBC (${l.wbc} /uL) exceeds 15,000 /uL (marked leukocytosis), warranting prompt clinical evaluation for acute bacterial sepsis, pneumonia, or localized suppurative infection.`
      : `Total leukocyte count (${l.wbc} /uL) remains within normal adult bounds (4,000-11,000 /uL), showing neither overt leukopenia nor bacterial leukocytosis.`,
  }]);
  drawBullet(`Hemoglobin (${l.hb || "n/a"} g/dL — ${hbS.label}):`, [{
    text: hbN === null
      ? "No hemoglobin value was recorded; baseline Hb helps detect both anemia and dengue-related hemoconcentration."
      : hbN < 10
      ? `Hemoglobin is below the 10.0 g/dL critical threshold (${l.hb} g/dL), reflecting reduced oxygen-carrying capacity that requires urgent evaluation for occult bleeding, hemolysis, or severe anemia.`
      : hbN < 12
      ? `Mildly below adult reference (${l.hb} g/dL); correlate with nutritional status and baseline anemia history.`
      : `Hemoglobin (${l.hb} g/dL) indicates preserved baseline oxygen transport without acute anemia. Clinicians should still compare serial Hb/hematocrit values over time, as a rising trend (>= 10-20% above baseline) during fever can signal plasma leakage and hemoconcentration.`,
  }]);
  drawBullet(`Blood Glucose (${l.glucose || "n/a"} mg/dL — ${gluS.label}):`, [{
    text: gluN === null
      ? "No random or fasting blood glucose reading was recorded."
      : gluN < 70
      ? `Verified glucose (${l.glucose} mg/dL) is in the hypoglycemic zone (< 70 mg/dL), risking neuroglycopenic symptoms and requiring immediate glucose replenishment.`
      : gluN >= 250
      ? `Verified glucose (${l.glucose} mg/dL) reaches the >= 250 mg/dL urgent hyperglycemia gate; assess urgently for dehydration, ketonuria, or diabetic ketoacidosis.`
      : `Random blood glucose (${l.glucose} mg/dL) is within stable non-critical limits, showing no immediate glycemic emergency.`,
  }]);

  // Verbatim OCR Transcript
  ensureSpace(90);
  ctx.strokeStyle = C_HAIR;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ML, y);
  ctx.lineTo(PAGE_W - MR, y);
  ctx.stroke();
  y += 22;
  ctx.font = `700 14px ${FONT_SANS}`;
  ctx.fillStyle = C_MUTED;
  ctx.fillText("VERBATIM OCR SOURCE TRANSCRIPT (HUMAN-VERIFIED BEFORE SCORING)", ML, y);
  y += 24;
  drawRuns([{ text: a.ocrRawExcerpt || "No lab image scanned; values manually entered or empty.", mono: true, size: 16 }], ML, CW, 16, 24, false);
  ctx.strokeStyle = C_HAIR;
  ctx.beginPath();
  ctx.moveTo(ML, y - 6);
  ctx.lineTo(PAGE_W - MR, y - 6);
  ctx.stroke();
  y += 14;

  // Section VI: 48h Trajectory (if history exists)
  const hist = a.historySnapshot || [];
  let secAction = "VI";
  let secScope = "VII";
  if (hist.length > 0) {
    secAction = "VII";
    secScope = "VIII";
    sectionHeading("VI", "Longitudinal 48-Hour Deterioration Trajectory", "SERIAL CHECK-IN LOG");
    drawTable(
      [1.3, 0.9, 0.9, 0.85, 1.1],
      ["Check-In Timestamp", "Temperature", "Pulse Rate", "SpO2", "Platelets"],
      hist.map((h) => [
        new Date(h.timestamp).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }),
        `${h.vitals?.tempC || "-"} C`,
        `${h.vitals?.hr || "-"} bpm`,
        `${h.vitals?.spo2 || "-"}%`,
        `${h.labs?.plt || "-"} /uL`,
      ]),
      true
    );
    if (hist.length >= 2) {
      const h0 = hist[0];
      const h1 = hist[hist.length - 1];
      const p0 = numOrNull(h0.labs?.plt);
      const p1 = numOrNull(h1.labs?.plt);
      const pltDelta = p0 && p1 ? ` (${(((p1 - p0) / p0) * 100).toFixed(1)}%)` : "";
      drawRuns([
        { text: "Trajectory Interpretation: ", bold: true, color: C_NAVY },
        { text: `Across ${hist.length} recorded check-ins, temperature shifted from ${h0.vitals?.tempC || "-"} C to ${h1.vitals?.tempC || "-"} C, pulse moved from ${h0.vitals?.hr || "-"} bpm to ${h1.vitals?.hr || "-"} bpm, and platelets changed from ${h0.labs?.plt || "-"} /uL to ${h1.labs?.plt || "-"} /uL${pltDelta}. Tracking 48-hour directional velocity detects progressive deterioration before abrupt collapse.` },
      ], ML, CW);
    }
  }

  // Section VII: Guidance
  sectionHeading(secAction, "Pre-Consultation Guidance & Clinician Handover Checklist", "CLINICAL ACTIONABILITY");
  drawBullet("Direct Emergency & Outpatient Triage Handover:", [{
    text: "Present this offline-generated clinical PDF directly to the receiving ER triage nurse or primary-care physician so symptom chronology, NEWS2 vital progression, and verified lab numbers can be acted on without repeating intake delays.",
  }]);
  drawBullet("Medication & Bleeding Safety Precaution:", [{
    text: pltN !== null && pltN < 150000
      ? `Because platelet count is below normal (${l.plt} /uL), strictly avoid aspirin, ibuprofen, diclofenac, naproxen, or other NSAIDs as well as intramuscular injections prior to physician review, since platelet inhibition increases mucosal and gastrointestinal bleeding risk; discuss paracetamol/acetaminophen with the clinician if no liver contraindication exists.`
      : "Bring a complete list of all antipyretics, analgesics, antibiotics, and chronic daily medications taken over the past 72 hours so the reviewing physician can verify safe dosing and interactions.",
  }]);
  drawBullet("Serial Monitoring & Red-Flag Return Criteria:", [{
    text: "Maintain oral hydration as tolerated and monitor closely for critical warning signs requiring immediate emergency escalation—specifically persistent vomiting, severe or worsening abdominal pain, lethargy or restlessness, postural dizziness, cold clammy extremities, decreased urine output, or any mucosal bleeding—while repeating Complete Blood Count (Hb, hematocrit, platelets) as ordered.",
  }]);

  // Section VIII: Evidence & Limitations + Signature
  sectionHeading(secScope, "Clinical Scope, Calibration Evidence & Methodological Boundaries", "EVIDENCE & LIMITATIONS");
  drawRuns([
    { text: "Intended Clinical Role: ", bold: true, color: C_NAVY },
    { text: "NavaMedicus functions strictly as an offline pre-consultation triage and laboratory red-flag prioritization aid (connect-src 'self', zero external telemetry). It does not issue a medical diagnosis, prescribe therapy, or replace physical examination by a licensed physician." },
  ], ML, CW);
  y += 6;
  drawRuns([
    { text: "Empirical Validation & Calibration Summary: ", bold: true, color: C_NAVY },
    { text: "The closed-set symptom classifier (69.74 KB L2 Multinomial Logistic Regression) was trained after removing 93.87% exact duplicate rows (4,961 -> 304 unique profiles across 41 conditions). Under 2-symptom noisy evaluation, entropy-guided active questioning raises Top-1 accuracy from 58.55% to 78.62% (90.46% Top-3 recall). Deterministic NEWS2 vital gating was audited on 199 real emergency department stays from MIMIC-IV-ED Demo v2.2 (85.7% hospital admission rate when NEWS2 >= 3 vs. 60.5% when < 3), and laboratory red-flag rules were audited on 1,018 real clinical dengue records from Mendeley Data (89.53% sensitivity, 98.75% specificity, 99.36% positive predictive value)." },
  ], ML, CW);
  y += 6;
  drawRuns([
    { text: "Known Failure Modes & Exclusion Criteria: ", bold: true, color: C_NAVY },
    { text: "Because the symptom model is bounded to 41 curated conditions and optical character recognition can misread low-contrast thermal slips, all extracted numeric lab values require direct human confirmation prior to interpretation. Patients experiencing severe dyspnea, chest pain, altered mental status, active hemorrhage, or pregnancy-related emergencies must seek immediate emergency care regardless of model output." },
  ], ML, CW);

  ensureSpace(135);
  y += 28;
  const sigW = (CW - 56) / 2;
  ctx.font = `700 14.5px ${FONT_SANS}`;
  ctx.fillStyle = C_MUTED;
  ctx.fillText("REVIEWING PHYSICIAN NAME & STAMP", ML, y);
  ctx.fillText("DATE / TIME / CLINICIAN SIGNATURE", ML + sigW + 56, y);
  y += 74;
  ctx.strokeStyle = C_RULE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(ML, y);
  ctx.lineTo(ML + sigW, y);
  ctx.moveTo(ML + sigW + 56, y);
  ctx.lineTo(PAGE_W - MR, y);
  ctx.stroke();

  // Stamp clean right-aligned footer (Page X of Y) onto every page
  const totalPages = pages.length;
  for (let i = 0; i < totalPages; i++) {
    const pctx = pages[i].getContext("2d");
    pctx.strokeStyle = C_RULE;
    pctx.lineWidth = 1;
    pctx.beginPath();
    pctx.moveTo(ML, 1666);
    pctx.lineTo(PAGE_W - MR, 1666);
    pctx.stroke();

    const label = `Page ${i + 1} of ${totalPages}`;
    pctx.font = `400 16px ${FONT_SANS}`;
    pctx.fillStyle = C_MUTED;
    const lw = pctx.measureText(label).width;
    pctx.fillText(label, PAGE_W - MR - lw, 1694);
  }

  return buildPdfBytesFromCanvases(pages);
}
