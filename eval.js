import { evaluateLabRedFlags } from "./clinical_engine.js";
import { runLabOCR } from "./ocr_engine.js";

const CASES = build25Cases();
let lastReport = null;

function build25Cases() {
  return [
    { hb: 13.4, plt: 245000, wbc: 6800, glucose: 96, lang: "id", style: "clean", comma: true },
    { hb: 11.2, plt: 88000, wbc: 3400, glucose: 112, lang: "id", style: "clean", comma: true },
    { hb: 6.8, plt: 195000, wbc: 8200, glucose: 94, lang: "en", style: "clean", comma: false },
    { hb: 14.1, plt: 44000, wbc: 2900, glucose: 108, lang: "id", style: "table", comma: true },
    { hb: 12.6, plt: 310000, wbc: 19200, glucose: 315, lang: "en", style: "table", comma: false },
    { hb: 9.4, plt: 132000, wbc: 5400, glucose: 64, lang: "id", style: "short", comma: true },
    { hb: 15.0, plt: 270000, wbc: 7100, glucose: 101, lang: "en", style: "short", comma: false },
    { hb: 10.8, plt: 95000, wbc: 3800, glucose: 120, lang: "id", style: "tilt", comma: true },
    { hb: 13.1, plt: 215000, wbc: 9500, glucose: 215, lang: "en", style: "tilt", comma: false },
    { hb: 7.5, plt: 165000, wbc: 6200, glucose: 88, lang: "id", style: "shadow", comma: true },
    { hb: 12.9, plt: 68000, wbc: 3100, glucose: 118, lang: "id", style: "shadow", comma: true },
    { hb: 14.5, plt: 290000, wbc: 7800, glucose: 92, lang: "en", style: "table", comma: false },
    { hb: 11.7, plt: 112000, wbc: 4100, glucose: 145, lang: "id", style: "clean", comma: true },
    { hb: 13.8, plt: 340000, wbc: 8900, glucose: 330, lang: "en", style: "shadow", comma: false },
    { hb: 8.9, plt: 182000, wbc: 15400, glucose: 110, lang: "id", style: "table", comma: true },
    { hb: 12.2, plt: 52000, wbc: 2800, glucose: 99, lang: "id", style: "blur", comma: true },
    { hb: 14.0, plt: 255000, wbc: 6500, glucose: 62, lang: "en", style: "blur", comma: false },
    { hb: 10.1, plt: 141000, wbc: 4900, glucose: 134, lang: "id", style: "tilt", comma: true },
    { hb: 15.2, plt: 230000, wbc: 7400, glucose: 105, lang: "en", style: "short", comma: false },
    { hb: 11.5, plt: 76000, wbc: 3300, glucose: 125, lang: "id", style: "table", comma: true },
    { hb: 6.4, plt: 198000, wbc: 11200, glucose: 91, lang: "en", style: "clean", comma: false },
    { hb: 13.3, plt: 280000, wbc: 6100, glucose: 245, lang: "id", style: "shadow", comma: true },
    { hb: 12.0, plt: 91000, wbc: 3700, glucose: 116, lang: "en", style: "blur", comma: false },
    { hb: 14.7, plt: 315000, wbc: 8400, glucose: 97, lang: "id", style: "short", comma: true },
    { hb: 9.8, plt: 48000, wbc: 2400, glucose: 66, lang: "id", style: "tilt", comma: true },
  ];
}

function renderCaseCanvas(item, idx) {
  const c = document.createElement("canvas");
  c.width = 920;
  c.height = 500;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, c.width, c.height);

  if (item.style === "shadow") {
    const g = ctx.createLinearGradient(0, 0, 920, 500);
    g.addColorStop(0, "#D4D4D8");
    g.addColorStop(1, "#FFFFFF");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  if (item.style === "tilt") {
    ctx.translate(460, 250);
    ctx.rotate((idx % 2 === 0 ? 1 : -1) * 0.045);
    ctx.translate(-460, -250);
  }
  if (item.style === "blur") {
    ctx.filter = "blur(0.9px)";
  }

  const fmtNum = (n, dec = false) => {
    if (dec) return item.comma ? n.toFixed(1).replace(".", ",") : n.toFixed(1);
    const s = String(Math.round(n));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, item.comma ? "." : ",");
  };

  ctx.fillStyle = "#111827";
  ctx.font = "bold 24px Arial";
  ctx.fillText(item.lang === "id" ? `HASIL LAB KLINIK #${idx + 1}` : `CLINICAL LAB REPORT #${idx + 1}`, 48, 64);

  const lines =
    item.style === "short"
      ? [
          `Hb        : ${fmtNum(item.hb, true)} g/dL`,
          `PLT       : ${(item.plt / 1000).toFixed(0)} 10^3/uL`,
          `WBC       : ${(item.wbc / 1000).toFixed(1)} 10^3/uL`,
          `GDS       : ${item.glucose} mg/dL`,
        ]
      : item.lang === "id"
      ? [
          `Hemoglobin (Hb)       : ${fmtNum(item.hb, true)} g/dL`,
          `Trombosit (PLT)       : ${fmtNum(item.plt)} /uL`,
          `Leukosit (WBC)        : ${fmtNum(item.wbc)} /uL`,
          `Glukosa Sewaktu (GDS) : ${item.glucose} mg/dL`,
        ]
      : [
          `Hemoglobin (Hb)       : ${fmtNum(item.hb, true)} g/dL`,
          `Platelets (PLT)       : ${fmtNum(item.plt)} /uL`,
          `White Blood Cell (WBC): ${fmtNum(item.wbc)} /uL`,
          `Glucose               : ${item.glucose} mg/dL`,
        ];

  ctx.font = "22px Courier New";
  lines.forEach((line, li) => {
    const y = 148 + li * 68;
    if (item.style === "table") {
      ctx.strokeStyle = "#94A3B8";
      ctx.strokeRect(44, y - 34, 820, 52);
    }
    ctx.fillText(line, 60, y);
  });
  return c;
}

document.getElementById("btn-run-bench").addEventListener("click", async () => {
  const btn = document.getElementById("btn-run-bench");
  const status = document.getElementById("bench-status");
  const tbody = document.querySelector("#bench-table tbody");
  btn.disabled = true;
  tbody.innerHTML = "";
  document.getElementById("bench-table").hidden = false;
  document.getElementById("bench-summary").hidden = false;

  let totalParams = 0;
  let exactParams = 0;
  let flagMatches = 0;
  let sumLat = 0;
  let sumConf = 0;
  const rowsLog = [];

  for (let i = 0; i < CASES.length; i++) {
    const item = CASES[i];
    status.textContent = `Running case ${i + 1}/${CASES.length} (${item.lang.toUpperCase()} · ${item.style})…`;
    const canvas = renderCaseCanvas(item, i);
    const res = await runLabOCR(canvas);

    let hits = 0;
    const tolCheck = (pred, gt, tol) => pred !== null && Math.abs(pred - gt) <= tol;
    if (tolCheck(res.values.hb, item.hb, 0.15)) hits++;
    if (tolCheck(res.values.plt, item.plt, 1000)) hits++;
    if (tolCheck(res.values.wbc, item.wbc, 150)) hits++;
    if (tolCheck(res.values.glucose, item.glucose, 1)) hits++;

    totalParams += 4;
    exactParams += hits;
    sumLat += res.latencyMs;
    sumConf += res.confidence;

    const gtTier = evaluateLabRedFlags(item, ["high_fever"]).level;
    const predTier = evaluateLabRedFlags(res.values, ["high_fever"]).level;
    if (gtTier === predTier) flagMatches++;

    rowsLog.push({
      id: i + 1,
      condition: `${item.lang}/${item.style}`,
      gt: item,
      pred: res.values,
      hits,
      confidence: res.confidence,
      latencyMs: res.latencyMs,
      gtTier,
      predTier,
    });

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${i + 1}</td>
      <td>${item.lang.toUpperCase()} · ${item.style}</td>
      <td>${item.hb} / ${item.plt} / ${item.wbc} / ${item.glucose}</td>
      <td>${res.values.hb ?? "—"} / ${res.values.plt ?? "—"} / ${res.values.wbc ?? "—"} / ${res.values.glucose ?? "—"}</td>
      <td><strong>${hits}/4</strong></td>
      <td>${res.confidence}%</td>
      <td>${res.latencyMs} ms</td>
    `;
    tbody.appendChild(tr);
  }

  const exactPct = ((exactParams / totalParams) * 100).toFixed(1);
  const flagPct = ((flagMatches / CASES.length) * 100).toFixed(1);
  const meanLat = Math.round(sumLat / CASES.length);
  const meanConf = Math.round(sumConf / CASES.length);

  document.getElementById("m-exact").textContent = `${exactPct}%`;
  document.getElementById("m-flag").textContent = `${flagPct}%`;
  document.getElementById("m-lat").textContent = `${meanLat} ms`;
  document.getElementById("m-conf").textContent = `${meanConf}%`;

  lastReport = {
    total_cases: CASES.length,
    parameter_accuracy_pct: Number(exactPct),
    red_flag_tier_match_pct: Number(flagPct),
    mean_latency_ms: meanLat,
    mean_confidence: meanConf,
    cases: rowsLog,
  };
  document.getElementById("btn-download-json").disabled = false;
  status.textContent = `Benchmark complete: ${exactParams}/${totalParams} parameters extracted cleanly (${exactPct}%), ${flagMatches}/${CASES.length} red-flag tier agreement.`;
  btn.disabled = false;
});

document.getElementById("btn-download-json").addEventListener("click", () => {
  if (!lastReport) return;
  const blob = new Blob([JSON.stringify(lastReport, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ocr_benchmark_report.json";
  a.click();
  URL.revokeObjectURL(url);
});
