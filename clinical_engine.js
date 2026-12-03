

export const HIGH_RISK_SYMPTOMS = new Set([
  "chest_pain",
  "breathlessness",
  "coma",
  "stomach_bleeding",
  "altered_sensorium",
  "weakness_of_one_body_side",
  "slurred_speech",
  "blood_in_sputum",
  "acute_liver_failure",
  "palpitations",
]);

export const URGENT_CONDITIONS = new Set([
  "Heart attack",
  "Paralysis (brain hemorrhage)",
]);

export function computeBMI(weightKg, heightCm) {
  const w = Number(weightKg);
  const h = Number(heightCm);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 40) {
    return null;
  }
  const meters = h / 100;
  const bmi = Math.round((w / (meters * meters)) * 10) / 10;
  let category = "normal";
  if (bmi < 18.5) category = "underweight";
  else if (bmi >= 30) category = "obese";
  else if (bmi >= 25) category = "overweight";
  return { bmi, category };
}

export function scoreNEWS2LikeVitals(vitals = {}) {
  const tempC = numOrNull(vitals.tempC);
  const hr = numOrNull(vitals.hr);
  const rr = numOrNull(vitals.rr);
  const spo2 = numOrNull(vitals.spo2);
  const sbp = numOrNull(vitals.sbp);
  const dbp = numOrNull(vitals.dbp);

  let score = 0;
  let maxSingleParam = 0;
  const flags = [];

  const add = (pts, msg) => {
    if (pts <= 0) return;
    score += pts;
    if (pts > maxSingleParam) maxSingleParam = pts;
    if (msg) flags.push({ pts, code: msg });
  };

  if (tempC !== null) {
    if (tempC <= 35.0) add(3, `Hypothermia (${tempC}°C <= 35.0)`);
    else if (tempC >= 39.1) add(2, `High fever (${tempC}°C >= 39.1)`);
    else if (tempC <= 36.0 || tempC >= 38.1) add(1, `Abnormal temp (${tempC}°C)`);
  }

  if (hr !== null) {
    if (hr <= 40 || hr >= 131) add(3, `Extreme heart rate (${hr} bpm)`);
    else if (hr >= 111) add(2, `Tachycardia (${hr} bpm >= 111)`);
    else if (hr <= 50 || hr >= 91) add(1, `Elevated/low HR (${hr} bpm)`);
  }

  if (rr !== null) {
    if (rr <= 8 || rr >= 25) add(3, `Critical resp. rate (${rr}/min)`);
    else if (rr >= 21) add(2, `Tachypnea (${rr}/min >= 21)`);
    else if (rr <= 11) add(1, `Low resp. rate (${rr}/min)`);
  }

  if (spo2 !== null) {
    if (spo2 <= 91) add(3, `Severe hypoxia (SpO2 ${spo2}% <= 91%)`);
    else if (spo2 <= 93) add(2, `Low oxygen (SpO2 ${spo2}% <= 93%)`);
    else if (spo2 <= 95) add(1, `Borderline SpO2 (${spo2}%)`);
  }

  if (sbp !== null) {
    if (sbp <= 90) add(3, `Hypotension / shock risk (SBP ${sbp} mmHg)`);
    else if (sbp >= 220) add(3, `Hypertensive crisis (SBP ${sbp} mmHg)`);
    else if (sbp <= 100) add(2, `Low SBP (${sbp} mmHg)`);
    else if (sbp >= 180 || (dbp !== null && dbp >= 120)) add(3, `Severe hypertension (${sbp}/${dbp ?? "?"} mmHg)`);
    else if (sbp <= 110) add(1, `Borderline low SBP (${sbp} mmHg)`);
  }

  return { score, maxSingleParam, flags };
}

export function evaluateLabRedFlags(labs = {}, selectedSymptoms = []) {
  const hb = numOrNull(labs.hb);
  const wbc = numOrNull(labs.wbc);
  const plt = numOrNull(labs.plt);
  const glucose = numOrNull(labs.glucose);
  const hasFever =
    selectedSymptoms.includes("high_fever") ||
    selectedSymptoms.includes("mild_fever") ||
    Boolean(labs.hasFever);

  const flags = [];
  let level = "none"; 
  const bump = (next, msg) => {
    flags.push({ level: next, msg });
    if (next === "urgent" || (next === "prompt" && level === "none")) level = next;
  };

  if (plt !== null) {
    if (plt < 50000) bump("urgent", `Critical thrombocytopenia (Platelets ${plt.toLocaleString()}/uL < 50,000)`);
    else if (plt < 100000) bump("urgent", `Severe low platelets (${plt.toLocaleString()}/uL < 100,000)`);
    else if (plt < 150000 && hasFever) bump("prompt", `Low platelets with fever (${plt.toLocaleString()}/uL — dengue watch)`);
    else if (plt < 150000) bump("prompt", `Borderline low platelets (${plt.toLocaleString()}/uL < 150,000)`);
  }

  if (hb !== null) {
    if (hb < 7.0) bump("urgent", `Severe anemia (Hb ${hb} g/dL < 7.0)`);
    else if (hb < 10.0) bump("prompt", `Moderate anemia (Hb ${hb} g/dL < 10.0)`);
  }

  if (wbc !== null) {
    if (wbc > 20000 || wbc < 2000) bump("urgent", `Critical WBC count (${wbc.toLocaleString()}/uL)`);
    else if ((wbc < 4000 && hasFever) || wbc > 13000) bump("prompt", `Abnormal WBC count (${wbc.toLocaleString()}/uL)`);
  }

  if (glucose !== null) {
    if (glucose < 70) bump("urgent", `Hypoglycemia alert (Glucose ${glucose} mg/dL < 70)`);
    else if (glucose >= 300) bump("urgent", `Severe hyperglycemia (Glucose ${glucose} mg/dL >= 300)`);
    else if (glucose >= 200) bump("prompt", `Elevated blood glucose (${glucose} mg/dL >= 200)`);
  }

  return { level, flags };
}

export function computeDeteriorationVelocity(history = [], current = {}, nowMs = Date.now()) {
  const cutoff = nowMs - 48 * 3600 * 1000;
  const recent = history
    .filter((item) => item && typeof item.timestamp === "number" && item.timestamp >= cutoff && item.timestamp < nowMs)
    .sort((a, b) => a.timestamp - b.timestamp);

  if (recent.length === 0) {
    return { hasHistory: false, hasTrendAlert: false, urgentTrend: false, deltas: {}, reasons: [] };
  }

  const prev = recent[recent.length - 1];
  const hoursElapsed = Math.max(0.5, Math.round(((nowMs - prev.timestamp) / 3600000) * 10) / 10);
  const deltas = {};
  const reasons = [];
  let urgentTrend = false;

  const curTemp = numOrNull(current.tempC);
  const prevTemp = numOrNull(prev.vitals?.tempC);
  if (curTemp !== null && prevTemp !== null) {
    const dT = Math.round((curTemp - prevTemp) * 10) / 10;
    deltas.tempC = dT;
    if (dT >= 1.0 && curTemp >= 38.0) {
      reasons.push(`Temperature rising +${dT}°C over ${hoursElapsed}h (now ${curTemp}°C)`);
    }
  }

  const curHr = numOrNull(current.hr);
  const prevHr = numOrNull(prev.vitals?.hr);
  if (curHr !== null && prevHr !== null) {
    const dHr = Math.round(curHr - prevHr);
    deltas.hr = dHr;
    if (dHr >= 15 && curHr >= 100) {
      reasons.push(`Heart rate jumped +${dHr} bpm over ${hoursElapsed}h (now ${curHr} bpm)`);
    }
  }

  const curSpo2 = numOrNull(current.spo2);
  const prevSpo2 = numOrNull(prev.vitals?.spo2);
  if (curSpo2 !== null && prevSpo2 !== null) {
    const dO2 = Math.round(curSpo2 - prevSpo2);
    deltas.spo2 = dO2;
    if (dO2 <= -3) {
      urgentTrend = curSpo2 <= 94;
      reasons.push(`Oxygen saturation dropped ${dO2}% over ${hoursElapsed}h (now ${curSpo2}%)`);
    }
  }

  const curSbp = numOrNull(current.sbp);
  const prevSbp = numOrNull(prev.vitals?.sbp);
  if (curSbp !== null && prevSbp !== null) {
    const dSbp = Math.round(curSbp - prevSbp);
    deltas.sbp = dSbp;
    if (dSbp <= -20 && curSbp <= 105) {
      urgentTrend = true;
      reasons.push(`Systolic BP fell ${dSbp} mmHg over ${hoursElapsed}h (now ${curSbp} mmHg)`);
    }
  }

  const curPlt = numOrNull(current.plt);
  const prevPlt = numOrNull(prev.labs?.plt);
  if (curPlt !== null && prevPlt !== null) {
    const dPlt = Math.round(curPlt - prevPlt);
    deltas.plt = dPlt;
    if (dPlt <= -30000) {
      urgentTrend = curPlt < 120000;
      reasons.push(`Platelets fell ${Math.abs(dPlt).toLocaleString()}/uL over ${hoursElapsed}h`);
    }
  }

  return {
    hasHistory: true,
    hoursElapsed,
    hasTrendAlert: reasons.length > 0,
    urgentTrend,
    deltas,
    reasons,
  };
}

export function combineTriageDecision({
  selectedSymptoms = [],
  topDifferentials = [],
  vitals = {},
  labs = {},
  history = [],
  nowMs = Date.now(),
}) {
  const bmi = computeBMI(vitals.weightKg, vitals.heightCm);
  const news2 = scoreNEWS2LikeVitals(vitals);
  const labEval = evaluateLabRedFlags(labs, selectedSymptoms);
  const velocity = computeDeteriorationVelocity(
    history,
    { ...vitals, plt: labs.plt },
    nowMs
  );

  
  const topProb = topDifferentials[0]?.prob ?? 0;
  const secondProb = topDifferentials[1]?.prob ?? 0;
  const nearTie = topProb < 0.25 && secondProb > 0 && topProb / secondProb < 1.35;
  const abstained = selectedSymptoms.length < 2 || topProb < 0.12 || nearTie;

  const symptomRedFlags = selectedSymptoms.filter((s) => HIGH_RISK_SYMPTOMS.has(s));
  const urgentConditionHit =
    !abstained &&
    topDifferentials.slice(0, 2).some((d) => URGENT_CONDITIONS.has(d.disease) && d.prob >= 0.25);

  let tier = "routine"; 
  const reasons = [];

  if (news2.maxSingleParam >= 3 || news2.score >= 5) {
    tier = "urgent";
    reasons.push(`NEWS2 vital score ${news2.score} (critical vital sign threshold)`);
  } else if (news2.score >= 3) {
    tier = "prompt";
    reasons.push(`NEWS2 vital score ${news2.score} (moderate vital abnormality)`);
  }

  if (labEval.level === "urgent") {
    tier = "urgent";
  } else if (labEval.level === "prompt" && tier === "routine") {
    tier = "prompt";
  }
  labEval.flags.forEach((f) => reasons.push(f.msg));

  if (symptomRedFlags.length > 0 || urgentConditionHit) {
    tier = "urgent";
    if (symptomRedFlags.length > 0) {
      reasons.push(`High-risk complaint reported (${symptomRedFlags.map((s) => s.replaceAll("_", " ")).join(", ")})`);
    }
    if (urgentConditionHit) {
      reasons.push(`High-urgency differential pattern detected (${topDifferentials[0].disease})`);
    }
  }

  if (velocity.urgentTrend) {
    tier = "urgent";
  } else if (velocity.hasTrendAlert && tier === "routine") {
    tier = "prompt";
  }
  velocity.reasons.forEach((r) => reasons.push(r));

  if (selectedSymptoms.length >= 3 && tier === "routine" && !abstained) {
    reasons.push("Multiple symptoms logged with stable vitals — schedule routine primary-care review if persistent");
  }

  return {
    tier,
    abstained,
    bmi,
    news2,
    labEval,
    velocity,
    reasons,
    topDifferentials: abstained ? [] : topDifferentials.slice(0, 3),
  };
}

export function buildTypstSource(assessment, nowIso = new Date().toISOString()) {
  const esc = (s) => String(s ?? "-").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const tierLabel =
    assessment.tier === "urgent"
      ? "URGENT / IGD RED FLAG"
      : assessment.tier === "prompt"
      ? "PROMPT CLINIC VISIT"
      : "ROUTINE MONITOR";

  const syms = (assessment.selectedSymptoms || []).map((s) => s.replaceAll("_", " ")).join(", ") || "None selected";
  const diffs = assessment.abstained
    ? "Withheld (Honest Abstention: insufficient or ambiguous symptoms)"
    : (assessment.topDifferentials || [])
        .map((d) => `${d.disease} (${Math.round(d.prob * 100)}%)`)
        .join("; ") || "None";
  const reasons = (assessment.reasons || []).map((r) => `  - "${esc(r)}"`).join("\n") || '  - "No immediate red flags triggered."';
  const v = assessment.vitals || {};
  const l = assessment.labs || {};

  return `// NavaMedicus Auto-Generated Clinical Handover (Typst 0.15+)
// Compile locally: typst compile navamedicus_handover.typ
#import "main.typ": triage_report

#triage_report(
  generated_at: "${esc(nowIso)}",
  urgency_tier: "${esc(tierLabel)}",
  news2_score: ${assessment.news2?.score ?? 0},
  bmi_text: "${esc(assessment.bmi ? `${assessment.bmi.bmi} (${assessment.bmi.category})` : "Not recorded")}",
  symptoms: "${esc(syms)}",
  differentials: "${esc(diffs)}",
  vitals: (
    temp: "${esc(v.tempC ?? "-")}",
    hr: "${esc(v.hr ?? "-")}",
    bp: "${esc(v.sbp ? `${v.sbp}/${v.dbp ?? "-"}` : "-")}",
    spo2: "${esc(v.spo2 ?? "-")}",
    rr: "${esc(v.rr ?? "-")}",
  ),
  labs: (
    hb: "${esc(l.hb ?? "-")}",
    wbc: "${esc(l.wbc ?? "-")}",
    plt: "${esc(l.plt ?? "-")}",
    glucose: "${esc(l.glucose ?? "-")}",
  ),
  ocr_excerpt: "${esc((assessment.ocrRawExcerpt || "Manual / No OCR scan attached").slice(0, 260).replace(/\n/g, " "))}",
  triggers: (
${reasons},
  ),
)
`;
}

function numOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
