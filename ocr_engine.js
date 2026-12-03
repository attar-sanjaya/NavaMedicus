

let sharedWorkerPromise = null;
let tesseractScriptPromise = null;

function ensureTesseractLoaded() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!tesseractScriptPromise) {
    tesseractScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "./vendor/tesseract/tesseract.min.js";
      script.async = true;
      script.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error("Tesseract global missing")));
      script.onerror = () => {
        tesseractScriptPromise = null;
        reject(new Error("Tier 2 OCR script unavailable offline. Enable Extensive Pack while online first."));
      };
      document.head.appendChild(script);
    });
  }
  return tesseractScriptPromise;
}

export async function getOfflineOCRWorker(onProgress) {
  await ensureTesseractLoaded();
  if (!sharedWorkerPromise) {
    const base = new URL("./vendor/tesseract/", window.location.href).href;
    sharedWorkerPromise = window.Tesseract.createWorker("eng", 1, {
      workerPath: `${base}worker.min.js`,
      corePath: base,
      langPath: `${base}lang`,
      workerBlobURL: false,
      gzip: true,
      logger: (m) => {
        if (typeof onProgress === "function" && m.status) {
          onProgress(m);
        }
      },
    }).catch((err) => {
      sharedWorkerPromise = null;
      throw err;
    });
  }
  return sharedWorkerPromise;
}

export async function preprocessForOCR(input) {
  const img = await toDrawable(input);
  const srcW = img.width || img.naturalWidth;
  const srcH = img.height || img.naturalHeight;
  
  const targetW = Math.min(2000, Math.max(1100, srcW));
  const scale = targetW / srcW;
  const w = Math.round(srcW * scale);
  const h = Math.round(srcH * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  let minL = 255;
  let maxL = 0;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (lum < minL) minL = lum;
    if (lum > maxL) maxL = lum;
  }
  const range = Math.max(20, maxL - minL);
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    
    const norm = ((lum - minL) / range) * 255;
    const boosted = norm < 135 ? Math.max(0, norm * 0.78) : Math.min(255, norm * 1.08);
    d[i] = d[i + 1] = d[i + 2] = boosted;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export async function runLabOCR(input, onProgress) {
  const t0 = performance.now();
  const canvas = await preprocessForOCR(input);
  const worker = await getOfflineOCRWorker(onProgress);
  const result = await worker.recognize(canvas);
  const latencyMs = Math.round(performance.now() - t0);

  const rawText = result?.data?.text || "";
  const confidence = Math.round(result?.data?.confidence ?? 0);
  const parsed = parseLabText(rawText);

  return {
    rawText,
    confidence,
    lowConfidence: confidence < 65,
    latencyMs,
    ...parsed,
  };
}

export function parseLabText(rawText) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const specs = [
    {
      key: "hb",
      regex: /(?:hemoglobin|haemoglobin|\bhb\b|\bhgb\b)[^\d\r\n]{0,20}(\d{1,2}(?:[.,]\d{1,2})?)/i,
      normalize: (num, line) => {
        
        if (num > 25 && num < 250 && /g\/?d[l1]/i.test(line)) return Math.round((num / 10) * 10) / 10;
        return num >= 2 && num <= 25 ? Math.round(num * 10) / 10 : null;
      },
    },
    {
      key: "plt",
      regex: /(?:trombosit|thrombocyte|platelets?|\bplt\b)[^\d\r\n]{0,22}(\d{1,3}(?:[.,]\d{3})+|\d{2,6}(?:[.,]\d{1,2})?)/i,
      normalize: (num, line, rawMatch) => {
        const val = parseLocaleIntegerOrDecimal(rawMatch);
        if (val === null) return null;
        if (val < 1000 && (/10\^?3|k\/u[l1]|ribu/i.test(line) || val >= 10)) {
          return Math.round(val * 1000);
        }
        return val >= 5000 && val <= 1500000 ? Math.round(val) : null;
      },
    },
    {
      key: "wbc",
      regex: /(?:leukosit|leucocytes?|white\s*blood|\bwbc\b)[^\d\r\n]{0,22}(\d{1,3}(?:[.,]\d{3})+|\d{1,5}(?:[.,]\d{1,2})?)/i,
      normalize: (num, line, rawMatch) => {
        const val = parseLocaleIntegerOrDecimal(rawMatch);
        if (val === null) return null;
        if (val < 100 && (/10\^?3|k\/u[l1]|ribu/i.test(line) || val < 60)) {
          return Math.round(val * 1000);
        }
        return val >= 500 && val <= 200000 ? Math.round(val) : null;
      },
    },
    {
      key: "glucose",
      regex: /(?:glukosa(?:\s*sewaktu|\s*puasa)?|gula\s*darah(?:\s*sewaktu)?|\bgds\b|\bgdp\b|glucose)[^\d\r\n]{0,22}(\d{2,3}(?:[.,]\d{1,2})?)/i,
      normalize: (num) => (num >= 20 && num <= 900 ? Math.round(num) : null),
    },
  ];

  const values = { hb: null, plt: null, wbc: null, glucose: null };
  const evidence = { hb: null, plt: null, wbc: null, glucose: null };

  for (const line of lines) {
    for (const spec of specs) {
      if (values[spec.key] !== null) continue;
      const m = line.match(spec.regex);
      if (!m) continue;
      const rawNum = m[1];
      const simpleFloat = parseFloat(rawNum.replace(",", "."));
      const normalized = spec.normalize(simpleFloat, line, rawNum);
      if (normalized !== null) {
        values[spec.key] = normalized;
        evidence[spec.key] = line;
      }
    }
  }

  return { values, evidence };
}

function parseLocaleIntegerOrDecimal(token) {
  const s = String(token || "").trim();
  if (!s) return null;
  
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) {
    return parseFloat(s.replace(/[.,]/g, ""));
  }
  
  const n = parseFloat(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function toDrawable(input) {
  if (input instanceof HTMLCanvasElement || input instanceof HTMLImageElement) {
    return Promise.resolve(input);
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(input);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}
