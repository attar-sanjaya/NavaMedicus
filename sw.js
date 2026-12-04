const TIER1_CACHE = "navamedicus-tier1-v47";
const TIER2_CACHE = "navamedicus-tier2-v47";

const TIER1_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=47",
  "./app.js?v=47",
  "./pdf_report.js",
  "./clinical_engine.js",
  "./manifest.webmanifest",
  "./assets/logo-mark-128.webp",
  "./assets/model_weights.json",
];

const TIER2_ASSETS = [
  "./assets/extensive_tfidf_pack.json",
  "./assets/slang_lexicon.json",
  "./assets/sky-bg.webp",
  "./assets/sky-night-bg.webp",
  "./report/main.typ",
  "./ocr_engine.js",
  "./vendor/tesseract/tesseract.min.js",
  "./vendor/tesseract/worker.min.js",
  "./vendor/tesseract/tesseract-core-simd-lstm.wasm.js",
  "./vendor/tesseract/lang/eng.traineddata.gz",
  "./eval.html",
  "./eval.js",
  "./assets/logo-mark.webp",
];

const TIER2_SET = new Set(TIER2_ASSETS.map((p) => new URL(p, self.location.href).pathname));
const APP_SHELL_EXT = /\.(?:html|css|js)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(TIER1_CACHE)
      .then((cache) => cache.addAll(TIER1_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== TIER1_CACHE && k !== TIER2_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "CACHE_TIER2") return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(TIER2_CACHE);
      const total = TIER2_ASSETS.length;
      let done = 0;
      for (const asset of TIER2_ASSETS) {
        const match = await cache.match(asset);
        if (!match) {
          await cache.add(asset);
        }
        done += 1;
        const clients = await self.clients.matchAll({ includeUncontrolled: true });
        for (const client of clients) {
          client.postMessage({ type: "TIER2_PROGRESS", done, total, ready: done === total });
        }
      }
    })().catch(async (err) => {
      const clients = await self.clients.matchAll({ includeUncontrolled: true });
      for (const client of clients) {
        client.postMessage({ type: "TIER2_ERROR", error: String(err) });
      }
    })
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  const isNavOrShell =
    event.request.mode === "navigate" ||
    (!TIER2_SET.has(reqUrl.pathname) && (reqUrl.pathname.endsWith("/") || APP_SHELL_EXT.test(reqUrl.pathname)));

  if (isNavOrShell) {
    event.respondWith(
      fetch(event.request, { cache: "no-cache" })
        .then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(TIER1_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return resp;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        if (resp && resp.status === 200) {
          const targetCache = TIER2_SET.has(reqUrl.pathname) ? TIER2_CACHE : TIER1_CACHE;
          const clone = resp.clone();
          caches.open(targetCache).then((cache) => cache.put(event.request, clone));
        }
        return resp;
      });
    })
  );
});
