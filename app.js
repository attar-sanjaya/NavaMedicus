import {
  combineTriageDecision,
  computeBMI,
} from "./clinical_engine.js";
import { buildClinicalReportPdfBlob } from "./pdf_report.js";

const HISTORY_KEY = "navamedicus_checkin_history_v1";
const DRAFT_KEY = "navamedicus_form_draft_v1";
const WORKSPACE_SESSION_KEY = "navamedicus_in_workspace";
const TIER2_CACHE_NAME = "navamedicus-tier2-v47";
// ponytail: single source of truth for auto-save, live recompute, and Clear All
const FORM_FIELD_IDS = [
  "p-name", "p-dob", "p-age",
  "complaint-text", "symptom-search",
  "v-weight", "v-height", "v-temp", "v-hr", "v-sbp", "v-dbp", "v-spo2", "v-rr",
  "l-hb", "l-plt", "l-wbc", "l-glu",
];

const KEYWORD_SYNONYMS = {
  itching: ["itching", "gatal"],
  skin_rash: ["skin rash", "bintik kulit"],
  nodal_skin_eruptions: ["nodal skin", "benjolan kulit"],
  continuous_sneezing: ["continuous sneezing", "bersin"],
  shivering: ["shivering", "menggigil"],
  chills: ["chills", "kedinginan"],
  joint_pain: ["joint pain", "nyeri sendi"],
  stomach_pain: ["stomach pain", "sakit perut"],
  acidity: ["acidity", "dada panas"],
  ulcers_on_tongue: ["ulcers on tongue", "sariawan lidah"],
  muscle_wasting: ["muscle wasting", "otot mengecil"],
  vomiting: ["vomiting", "muntah"],
  burning_micturition: ["burning micturition", "nyeri kencing"],
  "spotting_ urination": ["spotting urination", "flek kencing"],
  fatigue: ["fatigue", "lemas"],
  weight_gain: ["weight gain", "berat badan naik"],
  anxiety: ["anxiety", "cemas"],
  cold_hands_and_feets: ["cold hands and feet", "tangan kaki dingin"],
  mood_swings: ["mood swings", "mood labil"],
  weight_loss: ["weight loss", "berat badan turun"],
  restlessness: ["restlessness", "gelisah diam"],
  lethargy: ["lethargy", "lemas lesu"],
  patches_in_throat: ["patches in throat", "bercak tenggorokan"],
  irregular_sugar_level: ["irregular sugar", "gula darah tidak stabil"],
  cough: ["cough", "batuk"],
  high_fever: ["high fever", "demam tinggi"],
  sunken_eyes: ["sunken eyes", "mata cekung"],
  breathlessness: ["breathlessness", "sesak napas"],
  sweating: ["sweating", "berkeringat"],
  dehydration: ["dehydration", "mulut kering"],
  indigestion: ["indigestion", "perut begah"],
  headache: ["headache", "sakit kepala"],
  yellowish_skin: ["yellowish skin", "kulit kuning"],
  dark_urine: ["dark urine", "kencing gelap"],
  nausea: ["nausea", "mual"],
  loss_of_appetite: ["loss of appetite", "tidak nafsu makan"],
  pain_behind_the_eyes: ["pain behind the eyes", "nyeri belakang mata"],
  back_pain: ["back pain", "nyeri punggung"],
  constipation: ["constipation", "susah bab"],
  abdominal_pain: ["abdominal pain", "nyeri perut"],
  diarrhoea: ["diarrhoea", "diare"],
  mild_fever: ["mild fever", "demam ringan"],
  yellow_urine: ["yellow urine", "urine kuning"],
  yellowing_of_eyes: ["yellowing of eyes", "mata kuning"],
  acute_liver_failure: ["acute liver failure", "liver akut"],
  fluid_overload: ["fluid overload", "bengkak cairan"],
  swelling_of_stomach: ["swelling of stomach", "perut bengkak"],
  swelled_lymph_nodes: ["swelled lymph nodes", "kelenjar bengkak"],
  malaise: ["malaise", "badan rontok"],
  blurred_and_distorted_vision: ["blurred vision", "mata buram"],
  phlegm: ["phlegm", "dahak"],
  throat_irritation: ["throat irritation", "tenggorokan gatal"],
  redness_of_eyes: ["redness of eyes", "mata merah"],
  sinus_pressure: ["sinus pressure", "nyeri sinus"],
  runny_nose: ["runny nose", "hidung berair"],
  congestion: ["congestion", "hidung tersumbat"],
  chest_pain: ["chest pain", "nyeri dada"],
  weakness_in_limbs: ["weakness in limbs", "tangan kaki lemas"],
  fast_heart_rate: ["fast heart rate", "jantung berdebar cepat"],
  pain_during_bowel_movements: ["pain during bowel", "sakit saat bab"],
  pain_in_anal_region: ["pain in anal", "nyeri anus"],
  bloody_stool: ["bloody stool", "bab berdarah"],
  irritation_in_anus: ["irritation in anus", "anus gatal"],
  neck_pain: ["neck pain", "tengkuk sakit"],
  dizziness: ["dizziness", "berkunang"],
  cramps: ["cramps", "kram"],
  bruising: ["bruising", "memar"],
  obesity: ["obesity", "kegemukan"],
  swollen_legs: ["swollen legs", "kaki bengkak"],
  swollen_blood_vessels: ["swollen blood vessels", "pembuluh darah bengkak"],
  puffy_face_and_eyes: ["puffy face", "wajah bengkak"],
  enlarged_thyroid: ["enlarged thyroid", "tiroid membesar"],
  brittle_nails: ["brittle nails", "kuku rapuh"],
  swollen_extremeties: ["swollen extremities", "tangan kaki bengkak"],
  excessive_hunger: ["excessive hunger", "lapar terus"],
  extra_marital_contacts: ["extra marital", "ganti pasangan"],
  drying_and_tingling_lips: ["drying and tingling lips", "bibir kering kesemutan"],
  slurred_speech: ["slurred speech", "bicara pelo"],
  knee_pain: ["knee pain", "nyeri lutut"],
  hip_joint_pain: ["hip joint pain", "nyeri panggul"],
  muscle_weakness: ["muscle weakness", "otot lemah"],
  stiff_neck: ["stiff neck", "leher kaku"],
  swelling_joints: ["swelling joints", "sendi bengkak"],
  movement_stiffness: ["movement stiffness", "badan kaku"],
  spinning_movements: ["spinning", "kepala muter"],
  loss_of_balance: ["loss of balance", "hilang keseimbangan"],
  unsteadiness: ["unsteadiness", "jalan goyang"],
  weakness_of_one_body_side: ["weakness of one body side", "lemas sebelah badan"],
  loss_of_smell: ["loss of smell", "hilang penciuman"],
  bladder_discomfort: ["bladder discomfort", "kandung kemih tidak nyaman"],
  "foul_smell_of urine": ["foul smell of urine", "kencing bau menyengat"],
  continuous_feel_of_urine: ["continuous feel of urine", "ingin kencing terus"],
  passage_of_gases: ["passage of gases", "sering kentut"],
  internal_itching: ["internal itching", "gatal di dalam"],
  "toxic_look_(typhos)": ["toxic look", "tampak sakit berat"],
  depression: ["depression", "depresi"],
  irritability: ["irritability", "mudah marah"],
  muscle_pain: ["muscle pain", "nyeri otot"],
  altered_sensorium: ["altered sensorium", "ngaco"],
  red_spots_over_body: ["red spots", "bintik merah"],
  belly_pain: ["belly pain", "sakit perut tengah"],
  abnormal_menstruation: ["abnormal menstruation", "haid tidak teratur"],
  "dischromic _patches": ["dischromic patches", "bercak warna kulit"],
  watering_from_eyes: ["watering from eyes", "mata berair"],
  increased_appetite: ["increased appetite", "nafsu makan meningkat"],
  polyuria: ["polyuria", "sering kencing banyak"],
  family_history: ["family history", "keturunan"],
  mucoid_sputum: ["mucoid sputum", "dahak bening"],
  rusty_sputum: ["rusty sputum", "dahak kecoklatan"],
  lack_of_concentration: ["lack of concentration", "buyar pikiran"],
  visual_disturbances: ["visual disturbances", "pandangan berbayang"],
  receiving_blood_transfusion: ["blood transfusion", "transfusi darah"],
  receiving_unsterile_injections: ["unsterile injection", "suntikan tidak steril"],
  coma: ["coma", "koma"],
  stomach_bleeding: ["stomach bleeding", "pendarahan lambung"],
  distention_of_abdomen: ["distention of abdomen", "perut kembung keras"],
  history_of_alcohol_consumption: ["alcohol", "minum alkohol"],
  blood_in_sputum: ["blood in sputum", "batuk darah"],
  prominent_veins_on_calf: ["prominent veins", "varises betis"],
  palpitations: ["palpitations", "jantung berdebar"],
  painful_walking: ["painful walking", "sakit saat berjalan"],
  pus_filled_pimples: ["pus filled pimples", "jerawat bernanah"],
  blackheads: ["blackheads", "komedo hitam"],
  scurring: ["scarring", "bekas jerawat"],
  skin_peeling: ["skin peeling", "kulit mengelupas"],
  silver_like_dusting: ["silver like dusting", "kulit bersisik putih"],
  small_dents_in_nails: ["small dents in nails", "kuku berlubang kecil"],
  inflammatory_nails: ["inflammatory nails", "kuku meradang"],
  blister: ["blister", "lepuh"],
  red_sore_around_nose: ["red sore around nose", "luka merah sekitar hidung"],
  yellow_crust_ooze: ["yellow crust", "kerak kuning"],
};

const ID_SLANG_TO_EN_BRIDGE = {};

function normalizePhraseText(text) {
  return ` ${String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
}

function matchKeywordPhrase(paddedText, kw) {
  const normKw = String(kw || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return normKw.length >= 2 && paddedText.includes(` ${normKw} `);
}

function bridgeComplaintToEnglish(rawText) {
  const padded = normalizePhraseText(rawText);
  const extras = [];
  for (const [idTerm, enExpansion] of Object.entries(ID_SLANG_TO_EN_BRIDGE)) {
    if (matchKeywordPhrase(padded, idTerm)) extras.push(enExpansion);
  }
  for (const [sym, kws] of Object.entries(KEYWORD_SYNONYMS)) {
    if (kws.some((kw) => matchKeywordPhrase(padded, kw))) {
      extras.push(sym.replaceAll("_", " "));
    }
  }
  return extras.length > 0 ? `${rawText} ${extras.join(" ")}` : rawText;
}

const I18N = {
  id: {
    navModes: "Mode Triase",
    navHandover: "Handover",
    navStandards: "Standar",
    navValid: "Validasi",
    navAbout: "Tentang",
    heroTitle: "Triase klinis gratis yang berstandar dan offline.",
    heroSubtitle: "Ikuti skrining NavaMedicus untuk gejala, tanda vital, dan pembacaan hasil lab darah langsung di perangkatmu. Kapan pun dan di mana pun.",
    heroPrimaryCta: "Mulai triase klinismu sekarang",
    safetyStrong: "Alat bantu pra-konsultasi, bukan diagnosis.",
    safetyBody: "0 B meninggalkan perangkat Anda. Segera ke IGD jika nyeri dada hebat, sesak napas berat, atau perdarahan.",
    modeHeading: "Pilih mode triasemu",
    modeSub: "Mulai skrining instan di bawah 200 KB pada sinyal 2G, atau simpan paket OCR & NLP lengkap sekali saja.",
    quickTitle: "Triase Cepat Offline",
    quickDesc: "Mulai dengan uji cepat gejala dan tanda vital Anda terhadap 41 kondisi klinis dan ambang NEWS2 WHO. Tanpa bayar. Tanpa daftar. Tanpa unduhan. Mulai sekarang juga.",
    quickItem1: "132 gejala + pertanyaan pembeda berbasis entropi",
    quickItem2: "Honest Abstention saat gejala masih samar",
    quickItem3: "Skor vital NEWS2 + log perburukan 48 jam lokal",
    quickItem4: "Cek lab darah manual & ringkasan PDF",
    quickBtn: "Mulai triase cepat",
    fullTitle: "Pemeriksaan Lengkap & OCR Lab",
    fullDesc: "Jalankan pemeriksaan lengkap dengan NLP keluhan bebas (TF-IDF) dan OCR foto slip lab untuk menghasilkan laporan handover A4 PDF terstruktur bagi dokter Anda.",
    fullItem1: "Semua fitur Triase Cepat Offline",
    fullItem2: "NLP TF-IDF keluhan bebas (24 kategori kondisi)",
    fullItem3: "Tesseract Wasm OCR lokal untuk slip lab Indonesia / Inggris",
    fullItem4: "Baris bukti OCR verbatim + kotak edit manual",
    fullBtn: "Unduh paket & mulai mode lengkap",
    handoverTitle: "Ringkasan klinis siap dokter dalam genggaman.",
    handoverLead: "Hasilkan ringkasan A4 Print-to-PDF yang mencatat tren vital 48 jam, nilai trombosit/leukosit terverifikasi, dan tanda bahaya secara offline.",
    pil1Title: "Akses gratis daerah terpencil",
    pil1Body: "Tier 1 di bawah 200 KB muat di sinyal 2G yang lemah, menghilangkan biaya maupun registrasi sebelum ke klinik.",
    pil2Title: "Deteksi tren 48 jam",
    pil2Body: "Melacak penurunan SpO2 dan kenaikan nadi secara lokal antar-catatan agar perburukan cepat terdeteksi.",
    pil3Title: "Pembacaan lab dapat diverifikasi",
    pil3Body: "Menampilkan baris teks asli OCR di samping kolom angka yang dapat diedit manual oleh pengguna.",
    standardsTitle: "Disandingkan dengan standar klinis",
    standardsSub: "Ambang vital terkalibrasi, data gejala bebas duplikat, dan kohort klinis DBD nyata.",
    std1Title: "Selaras WHO / NEWS2",
    std1Body: "Ambang vital mengikuti standar Royal College of Physicians NEWS2 dan tervalidasi pada 222 kasus MIMIC-IV-ED (94,44% tangkapan ESI <= 2).",
    std2Title: "Terdeduplikasi & Jujur",
    std2Body: "93,87% baris duplikat Kaggle dihapus sebelum validasi silang (95,7% Top-1 pada 30% dropout). Input samar memicu Honest Abstention.",
    std3Title: "Aturan Klinis Dengue Mendeley",
    std3Body: "Aturan PLT < 150k atau WBC < 4k meraih sensitivitas 93,3% dan spesifisitas 98,8% pada 1.018 pasien DBD (AUROC 0,994).",
    closingTitle: "Siap memeriksa gejala atau hasil tes darah Anda?",
    closingSub: "Pilih triase cepat 2G sekarang atau aktifkan mode lengkap dengan OCR lab dalam sekali klik.",
    footerTag: "PWA triase pra-konsultasi tanpa server untuk pasien lab mandiri dan klinik minim sinyal.",
    footerCol1: "Mode Triase",
    footerCol2: "Bukti & Dataset",
    footerCol3: "Teknologi Offline",
    footerTermsLink: "Ketentuan & Privasi Data Lokal",
    termsSummary: "Ketentuan Penggunaan & Privasi Data Medis Sensitif (Hanya tersimpan di perangkat masing-masing)",
    termsP1: "Penyimpanan lokal masing-masing: Identitas pasien, keluhan, tanda vital, riwayat 48 jam, foto lab, dan laporan PDF hanya diproses dan disimpan di penyimpanan browser perangkat Anda sendiri (0 B diunggah; tanpa server pusat).",
    termsP2: "Kendali penuh pengguna: Gunakan Hapus semua atau Hapus riwayat kapan saja untuk menghapus data lokal, terutama saat memakai perangkat klinik atau perangkat bersama.",
    termsP3: "Alat bantu pra-konsultasi, bukan diagnosis medis: Segera ke IGD jika mengalami nyeri dada hebat, sesak napas berat, atau perdarahan aktif.",
    backLandingBtn: "<- Ganti Mode Triase",
    resetBtn: "Hapus semua",
    telSymptoms: "gejala",
    telNews2: "risiko vital",
    telTrend: "peringatan tren",
    telPrivacy: "diunggah",
    step0Title: "0. Identitas Pasien",
    step0Desc: "Ditampilkan pada laporan PDF / Typst handover Anda dan tersimpan 100% lokal di perangkat.",
    step0Privacy: "Data medis sensitif hanya disimpan di browser perangkat Anda masing-masing (0 B diunggah).",
    termsLinkShort: "Ketentuan Penggunaan",
    pNameLabel: "Nama Lengkap Pasien",
    pDobLabel: "Tanggal Lahir",
    pAgeLabel: "Usia (Tahun)",
    step1Title: "I. Keluhan & Gejala",
    step1Desc: "Ketik keluhan dalam Bahasa Indonesia atau Inggris, atau pilih dari 132 gejala klinis.",
    complaintLabel: "Tulis keluhan singkat",
    matchBtn: "Cocokkan",
    searchSymLabel: "Cari daftar gejala",
    selectedWord: "Gejala tercatat",
    activeQTitle: "Pertanyaan Pembeda",
    activeQHint: "Pilih minimal 1 gejala untuk memunculkan pertanyaan pembeda.",
    step2Title: "II. Tanda Vital & Tren 48 Jam",
    step2Desc: "Dinilai dengan ambang WHO / NEWS2 dan disimpan lokal untuk melacak perburukan.",
    saveCheckinBtn: "Simpan Catatan",
    clearHistBtn: "Hapus riwayat",
    historyTitle: "Riwayat Check-in 48 Jam",
    step3Title: "III. OCR Hasil Lab & Cek Manual",
    step3Desc: "Membaca foto secara offline di Wasm. Cocokkan angka dengan teks aslinya.",
    uploadLabBtn: "Upload Foto Lab",
    sampleLabBtn: "Tes Slip Lab Bawaan",
    rawOcrToggle: "Lihat transkrip OCR lengkap",
    triageStatusLabel: "Hasil Triase",
    acuityKicker: "Tindakan disarankan",
    triggersHeading: "Tanda Bahaya & Sinyal Tren",
    diffHeading: "Kemungkinan Kondisi",
    readPdfBtn: "Baca PDF",
    downloadPdfBtn: "Download PDF",
  },
};

const state = {
  lang: "en",
  activeMode: "quick",
  model: null,
  tfidfPack: null,
  tier2Ready: false,
  selectedSymptoms: new Set(),
  askedDismissed: new Set(),
  history: loadHistory(),
  ocrRawExcerpt: "",
  lastAssessment: null,
};

const $ = (id) => document.getElementById(id);

async function init() {
  registerSW();

  try {
    const resp = await fetch("./assets/model_weights.json");
    state.model = await resp.json();
  } catch (err) {
    console.error("Failed to load model_weights.json:", err);
  }

  await refreshTier2Status();
  loadDraft();
  bindControls();
  renderSymptomSuggestions();
  renderHistory();
  recompute();
  if (sessionStorage.getItem(WORKSPACE_SESSION_KEY) === "1") {
    openWorkspace(state.activeMode, { silentScroll: true });
  }
}

function registerSW() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {});
  navigator.serviceWorker.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg) return;
    if (msg.type === "TIER2_PROGRESS") {
      const btn = $("btn-download-tier2");
      const status = $("tier-status-text");
      const lfb = $("landing-tier-feedback");
      if (msg.ready) {
        loadTier2TfidfPack().then(() => setTier2UIReady(true));
      } else {
        const pctMsg = `Downloading Extensive Pack (${msg.done}/${msg.total})...`;
        if (status && btn) {
          status.textContent = pctMsg;
          btn.disabled = true;
        }
        if (lfb) lfb.textContent = pctMsg;
      }
    } else if (msg.type === "TIER2_ERROR") {
      const status = $("tier-status-text");
      const btn = $("btn-download-tier2");
      const lfb = $("landing-tier-feedback");
      const errMsg = "Tier 2 download interrupted. Connect briefly and retry.";
      if (status) status.textContent = errMsg;
      if (lfb) lfb.textContent = errMsg;
      if (btn) btn.disabled = false;
    }
  });

  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add("is-inview"); io.unobserve(e.target); }
      }
    }, { threshold: 0.1 });
    document.querySelectorAll(".ef-section").forEach((el) => { el.classList.add("reveal-ready"); io.observe(el); });
  }
}

async function refreshTier2Status() {
  if (!("caches" in window)) return;
  try {
    const cache = await caches.open(TIER2_CACHE_NAME);
    const hasPack = await cache.match("./assets/extensive_tfidf_pack.json");
    const hasOcr = await cache.match("./vendor/tesseract/lang/eng.traineddata.gz");
    if (hasPack && hasOcr) {
      await loadTier2TfidfPack();
      setTier2UIReady(true);
    }
  } catch {
    
  }
}

async function loadTier2TfidfPack() {
  if (!state.tfidfPack) {
    try {
      const resp = await fetch("./assets/extensive_tfidf_pack.json");
      if (resp.ok) state.tfidfPack = await resp.json();
    } catch {
      
    }
  }
  try {
    const lexResp = await fetch("./assets/slang_lexicon.json");
    if (lexResp.ok) {
      const { _bridge, ...syns } = await lexResp.json();
      Object.assign(KEYWORD_SYNONYMS, syns);
      if (_bridge) Object.assign(ID_SLANG_TO_EN_BRIDGE, _bridge);
    }
  } catch {
    
  }
  return state.tfidfPack;
}

function updateModeLabel() {
  const lbl = $("active-mode-label");
  if (!lbl) return;
  if (state.activeMode === "full") {
    lbl.textContent = state.lang === "id" ? "Mode Lengkap + OCR Lab (Tier 2)" : "Complete Triage + Lab OCR (Tier 2)";
  } else {
    lbl.textContent = state.lang === "id" ? "Triase Cepat Offline (<200 KB)" : "Quick Offline Mode (Tier 1)";
  }
}

function showLanding(scrollTargetId) {
  sessionStorage.removeItem(WORKSPACE_SESSION_KEY);
  $("landing-view").hidden = false;
  $("workspace-view").hidden = true;
  if ($("closing-cta-band")) $("closing-cta-band").hidden = false;
  if (scrollTargetId && $(scrollTargetId)) {
    $(scrollTargetId).scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function openWorkspace(mode, { silentScroll = false } = {}) {
  state.activeMode = mode;
  sessionStorage.setItem(WORKSPACE_SESSION_KEY, "1");
  saveDraft();
  updateModeLabel();
  $("landing-view").hidden = true;
  $("workspace-view").hidden = false;
  if ($("closing-cta-band")) $("closing-cta-band").hidden = true;
  if (!silentScroll) window.scrollTo({ top: 0, behavior: "smooth" });
}

function setTier2UIReady(ready) {
  state.tier2Ready = ready;
  const status = $("tier-status-text");
  const btn = $("btn-download-tier2");
  const enterFull = $("btn-enter-full");
  const lfb = $("landing-tier-feedback");
  if (ready) {
    if (status) {
      status.textContent =
        state.lang === "id"
          ? "Tier 1 (<200 KB) + Tier 2 Paket Lengkap (TF-IDF + OCR) siap offline."
          : "Tier 1 (<200 KB) + Tier 2 Extensive Pack (TF-IDF + OCR) cached offline.";
    }
    if (btn) {
      btn.textContent = state.lang === "id" ? "Paket Lengkap Tersimpan" : "Extensive Pack Cached";
      btn.disabled = true;
    }
    if (enterFull) {
      enterFull.textContent = state.lang === "id" ? "Mulai Mode Lengkap (Tersimpan Offline)" : "Start Full Triage (Cached Offline)";
      enterFull.disabled = false;
    }
    if (lfb) lfb.textContent = "";
  } else {
    if (status) {
      status.textContent =
        state.lang === "id"
          ? "Tier 1 Mode Cepat Offline Aktif (<200 KB)."
          : "Tier 1 Quick Offline Active (<200 KB core).";
    }
    if (btn) {
      btn.textContent =
        state.lang === "id"
          ? "Unduh Paket Lengkap (~6 MB: NLP + OCR)"
          : "Enable Extensive Pack (~6 MB: Free-Text NLP + OCR)";
      btn.disabled = false;
    }
    if (enterFull) {
      enterFull.textContent = state.lang === "id" ? "Unduh paket & mulai mode lengkap" : "Enable Pack & Start Full Triage";
      enterFull.disabled = false;
    }
  }
}

async function triggerTier2Download() {
  const status = $("tier-status-text");
  const btn = $("btn-download-tier2");
  const lfb = $("landing-tier-feedback");
  if (navigator.onLine === false) {
    const offMsg = "Offline right now. Tier 1 Quick Mode keeps running; download Tier 2 when signal returns.";
    if (status) status.textContent = offMsg;
    if (lfb) lfb.textContent = offMsg;
    return false;
  }
  if (btn) btn.disabled = true;
  if (status) status.textContent = "Caching Tier 2 static pack (TF-IDF + Wasm OCR)...";
  if (lfb) lfb.textContent = "Caching Tier 2 static pack (~6 MB) for offline OCR + NLP...";
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg.active) {
        reg.active.postMessage({ type: "CACHE_TIER2" });
        await loadTier2TfidfPack();
        return true;
      }
    }
    await loadTier2TfidfPack();
    setTier2UIReady(Boolean(state.tfidfPack));
    return Boolean(state.tfidfPack);
  } catch {
    if (status) status.textContent = "Tier 2 download failed. Tier 1 Quick Mode remains active.";
    if (lfb) lfb.textContent = "Download failed. Try Quick Check or retry when connected.";
    if (btn) btn.disabled = false;
    return false;
  }
}

async function startFullTriage(triggerBtn) {
  if (!state.tier2Ready && triggerBtn) {
    triggerBtn.disabled = true;
    await triggerTier2Download();
    triggerBtn.disabled = false;
  }
  openWorkspace("full");
}

function bindControls() {
  $("brand-home-link").addEventListener("click", (e) => {
    e.preventDefault();
    showLanding();
  });
  $("nav-modes-link").addEventListener("click", (e) => {
    e.preventDefault();
    showLanding("mode-choice");
  });
  $("nav-handover-link").addEventListener("click", (e) => {
    e.preventDefault();
    showLanding("handover-band");
  });
  $("nav-standards-link").addEventListener("click", (e) => {
    e.preventDefault();
    showLanding("standards-band");
  });
  $("nav-valid-link").addEventListener("click", (e) => {
    e.preventDefault();
    showLanding("research-heading");
  });
  $("nav-about-link").addEventListener("click", (e) => {
    e.preventDefault();
    showLanding("about-band");
  });
  document.querySelectorAll('a[href="#terms-notice"]').forEach((a) => {
    a.addEventListener("click", () => { if ($("terms-notice")) $("terms-notice").open = true; });
  });

  $("btn-back-landing").addEventListener("click", () => showLanding("mode-choice"));

  $("btn-enter-quick").addEventListener("click", () => openWorkspace("quick"));
  $("btn-closing-quick").addEventListener("click", () => openWorkspace("quick"));
  $("btn-enter-full").addEventListener("click", (e) => startFullTriage(e.currentTarget));
  $("btn-closing-full").addEventListener("click", (e) => startFullTriage(e.currentTarget));
  $("btn-lang").addEventListener("click", () => {
    state.lang = state.lang === "en" ? "id" : "en";
    applyI18n();
  });

  $("btn-theme").addEventListener("click", (e) => {
    const html = document.documentElement;
    const btn = e.currentTarget;
    const apply = () => {
      const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
      html.setAttribute("data-theme", next);
      btn.setAttribute("aria-pressed", String(next === "dark"));
    };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // ponytail: native View Transitions API fades whole page + sky photos; fallback skips cleanly
    if (!reduce && document.startViewTransition) document.startViewTransition(apply);
    else apply();
  });

  $("btn-text-size").addEventListener("click", (e) => {
    const html = document.documentElement;
    const next = html.getAttribute("data-text") === "large" ? "normal" : "large";
    html.setAttribute("data-text", next);
    e.currentTarget.setAttribute("aria-pressed", String(next === "large"));
  });

  $("symptom-search").addEventListener("input", renderSymptomSuggestions);
  $("btn-download-tier2").addEventListener("click", triggerTier2Download);
  $("btn-match-text").addEventListener("click", matchComplaintText);
  const syncAgeFromDob = () => {
    const yrs = calcAgeFromDob($("p-dob").value);
    if (yrs !== "") $("p-age").value = yrs;
  };
  $("p-dob").addEventListener("input", syncAgeFromDob);
  $("p-dob").addEventListener("change", () => {
    syncAgeFromDob();
    recompute();
  });
  $("complaint-text").addEventListener("input", (e) => {
    const el = e.currentTarget;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  });
  $("complaint-text").addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") matchComplaintText();
  });

  FORM_FIELD_IDS.forEach((id) => {
    $(id).addEventListener("input", recompute);
  });

  $("btn-save-checkin").addEventListener("click", saveCurrentCheckin);
  $("btn-clear-history").addEventListener("click", () => {
    state.history = [];
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
    recompute();
  });

  $("lab-file-input").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) processLabImage(file);
  });

  $("btn-sample-lab").addEventListener("click", () => {
    const canvas = buildSampleLabCanvas({ blurry: false });
    processLabImage(canvas);
  });

  $("btn-reset").addEventListener("click", resetAll);

  function buildCurrentPdfBlob() {
    const pt = formatPatientMeta(state.lastAssessment?.patient);
    return buildClinicalReportPdfBlob(state.lastAssessment, {
      tier2Ready: state.tier2Ready,
      patientName: pt.name,
      patientAge: pt.age,
      patientDob: pt.dob,
    });
  }

  function openInlinePdfDialog(blobUrl) {
    let dlg = document.getElementById("nm-pdf-dialog");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "nm-pdf-dialog";
      dlg.style.cssText = "width:min(96vw,960px);height:90vh;padding:0;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;";
      dlg.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 14px;background:#103048;color:#fff;font-size:14px;"><strong>NavaMedicus Clinical Report (PDF)</strong><button type="button" id="nm-pdf-close" style="background:transparent;color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:6px;padding:4px 10px;cursor:pointer;">Close</button></div><iframe id="nm-pdf-frame" title="NavaMedicus PDF Viewer" style="width:100%;height:calc(100% - 42px);border:0;"></iframe>`;
      document.body.appendChild(dlg);
      dlg.querySelector("#nm-pdf-close").addEventListener("click", () => dlg.close());
    }
    dlg.querySelector("#nm-pdf-frame").src = blobUrl;
    dlg.showModal();
  }

  $("btn-read-pdf").addEventListener("click", async () => {
    // ponytail: open tab synchronously inside user gesture so Chrome opens its native PDF tab; fallback to native <dialog> if popups are blocked
    const previewWin = window.open("", "_blank");
    if (previewWin) {
      previewWin.document.title = "NavaMedicus Clinical Report (PDF)";
      previewWin.document.body.innerHTML = "<p style='font-family:Candara,sans-serif;padding:24px;color:#103048;'>Generating offline PDF report...</p>";
    }
    try {
      setFeedback(state.lang === "id" ? "Menyiapkan PDF..." : "Generating PDF...");
      const url = URL.createObjectURL(await buildCurrentPdfBlob());
      if (previewWin && !previewWin.closed) {
        previewWin.location.replace(url);
      } else {
        openInlinePdfDialog(url);
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      setFeedback(state.lang === "id" ? "PDF dibuka di viewer browser." : "PDF opened in browser viewer.");
    } catch (err) {
      if (previewWin && !previewWin.closed) previewWin.close();
      setFeedback(`Failed to generate PDF: ${err?.message || err}`);
    }
  });

  $("btn-download-pdf").addEventListener("click", async () => {
    try {
      setFeedback(state.lang === "id" ? "Menyiapkan PDF..." : "Generating PDF...");
      const url = URL.createObjectURL(await buildCurrentPdfBlob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "NavaMedicus_Clinical_Report.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setFeedback(state.lang === "id" ? "NavaMedicus_Clinical_Report.pdf diunduh." : "Downloaded NavaMedicus_Clinical_Report.pdf.");
    } catch (err) {
      setFeedback(`Failed to download PDF: ${err?.message || err}`);
    }
  });
}

function applyI18n() {
  const dict = I18N.id;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (el.dataset.en === undefined) el.dataset.en = el.textContent;
    if (state.lang === "id" && dict[key]) {
      el.textContent = dict[key];
    } else if (state.lang === "en" && el.dataset.en !== undefined) {
      el.textContent = el.dataset.en;
    }
  });
  updateModeLabel();
  setTier2UIReady(state.tier2Ready);
  recompute();
}

function formatSymName(sym) {
  return sym.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function scoreFreeTextTier2(rawText) {
  const pack = state.tfidfPack;
  if (!pack) return [];
  const bridged = bridgeComplaintToEnglish(rawText);
  const words = (bridged.toLowerCase().match(/[a-z]+/g) || []).filter((w) => w.length > 1);
  if (words.length === 0) return [];
  const tokens = [...words];
  for (let i = 0; i < words.length - 1; i++) tokens.push(`${words[i]}_${words[i + 1]}`);

  const counts = new Map();
  for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);

  const vec = new Float64Array(pack.vocab.length);
  let normSq = 0;
  for (let j = 0; j < pack.vocab.length; j++) {
    const cnt = counts.get(pack.vocab[j]);
    if (cnt) {
      const val = (1 + Math.log(cnt)) * pack.idf[j];
      vec[j] = val;
      normSq += val * val;
    }
  }
  if (normSq <= 0) return [];
  const invNorm = 1 / Math.sqrt(normSq);

  const logits = pack.classes.map((cls, c) => {
    const row = pack.W[c];
    let z = pack.b[c];
    for (let j = 0; j < vec.length; j++) {
      if (vec[j] !== 0) z += row[j] * (vec[j] * invNorm);
    }
    return z;
  });
  const maxL = Math.max(...logits);
  const exps = logits.map((z) => Math.exp(z - maxL));
  const sumExp = exps.reduce((a, b2) => a + b2, 0);
  return pack.classes
    .map((disease, c) => ({
      disease,
      prob: exps[c] / sumExp,
      topSymptoms: pack.class_top_symptoms[c] || [],
    }))
    .sort((a, b2) => b2.prob - a.prob)
    .slice(0, 3);
}

function extractSymptomsFromText(rawTxt) {
  const paddedTxt = normalizePhraseText(rawTxt);
  const found = [];
  if (!paddedTxt.trim()) return found;
  for (const [sym, kws] of Object.entries(KEYWORD_SYNONYMS)) {
    if (kws.some((kw) => matchKeywordPhrase(paddedTxt, kw))) {
      found.push(sym);
    }
  }
  return found;
}

function matchComplaintText() {
  const rawTxt = $("complaint-text").value;
  if (!rawTxt.trim()) return;
  const found = extractSymptomsFromText(rawTxt);
  let added = 0;
  for (const sym of found) {
    if (!state.selectedSymptoms.has(sym)) added++;
    state.selectedSymptoms.add(sym);
  }

  renderSymptomSuggestions();
  recompute();
  setFeedback(
    added > 0
      ? `Matched ${added} symptom(s) locally.`
      : "No keyword match found. Select from the symptom list below."
  );
}

function renderSymptomSuggestions() {
  const pool = $("symptom-suggestions");
  const selectedPool = $("selected-chips");
  pool.innerHTML = "";
  selectedPool.innerHTML = "";

  const features = state.model?.features || Object.keys(KEYWORD_SYNONYMS);
  const rawQuery = $("symptom-search").value.trim().toLowerCase();
  const normQuery = rawQuery.replace(/\s+/g, "_");
  const matches = features
    .filter((f) => {
      if (state.selectedSymptoms.has(f)) return false;
      if (!rawQuery) return true;
      if (f.includes(normQuery) || f.replaceAll("_", " ").includes(rawQuery)) return true;
      return (KEYWORD_SYNONYMS[f] || []).some((kw) => kw.includes(rawQuery));
    })
    .slice(0, rawQuery ? 8 : 5);

  for (const sym of matches) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-chip";
    btn.textContent = `+ ${formatSymName(sym)}`;
    btn.addEventListener("click", () => {
      state.selectedSymptoms.add(sym);
      renderSymptomSuggestions();
      recompute();
    });
    pool.appendChild(btn);
  }

  for (const sym of state.selectedSymptoms) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-chip is-selected";
    btn.textContent = `${formatSymName(sym)} ×`;
    btn.addEventListener("click", () => {
      state.selectedSymptoms.delete(sym);
      renderSymptomSuggestions();
      recompute();
    });
    selectedPool.appendChild(btn);
  }

  $("selected-count").textContent = String(state.selectedSymptoms.size);
}

function predictSymptomProbs(activeSymSet) {
  const syms = activeSymSet || state.selectedSymptoms;
  if (!state.model || syms.size === 0) return [];
  const { classes, features, W, b } = state.model;
  const x = features.map((f) => (syms.has(f) ? 1 : 0));

  const logits = W.map((row, ci) => {
    let acc = b[ci];
    for (let j = 0; j < x.length; j++) {
      if (x[j]) acc += row[j];
    }
    return acc;
  });

  const maxLogit = Math.max(...logits);
  const exps = logits.map((l) => Math.exp(l - maxLogit));
  const sumExp = exps.reduce((a, c) => a + c, 0) || 1;
  return classes
    .map((disease, ci) => ({ disease, prob: exps[ci] / sumExp, idx: ci }))
    .sort((a, b2) => b2.prob - a.prob);
}

function renderActiveQuestions(sortedProbs, activeSymSet) {
  const list = $("active-q-list");
  const hint = $("active-q-hint");
  const syms = activeSymSet || state.selectedSymptoms;
  list.innerHTML = "";
  list.hidden = true;

  if (!state.model || syms.size === 0 || sortedProbs.length === 0) {
    hint.hidden = false;
    return;
  }
  hint.hidden = true;

  const { features, p_sym_given_class: pSym } = state.model;
  const top6 = sortedProbs.slice(0, 6);
  const subSum = top6.reduce((a, d) => a + d.prob, 0) || 1;
  const pSub = top6.map((d) => d.prob / subSum);
  const baseH = -pSub.reduce((a, p) => a + (p > 1e-12 ? p * Math.log2(p) : 0), 0);

  const candidates = [];
  for (let j = 0; j < features.length; j++) {
    const sym = features[j];
    if (syms.has(sym) || state.askedDismissed.has(sym)) continue;
    let pJ1 = 0;
    for (let k = 0; k < top6.length; k++) {
      pJ1 += pSub[k] * pSym[top6[k].idx][j];
    }
    const pJ0 = 1 - pJ1;
    if (pJ1 < 0.02 || pJ0 < 0.02) continue;

    let h1 = 0;
    let h0 = 0;
    for (let k = 0; k < top6.length; k++) {
      const pj = pSym[top6[k].idx][j];
      const q1 = (pSub[k] * pj) / pJ1;
      const q0 = (pSub[k] * (1 - pj)) / pJ0;
      if (q1 > 1e-12) h1 -= q1 * Math.log2(q1);
      if (q0 > 1e-12) h0 -= q0 * Math.log2(q0);
    }
    const gain = baseH - (pJ1 * h1 + pJ0 * h0);
    if (gain > 0.01) candidates.push({ sym, gain });
  }

  candidates.sort((a, b2) => b2.gain - a.gain);
  const picks = candidates.slice(0, 1); 
  if (picks.length === 0) {
    hint.textContent = "Uncertainty minimized for current top candidates.";
    hint.hidden = false;
    return;
  }

  list.hidden = false;
  for (const item of picks) {
    const row = document.createElement("div");
    row.className = "active-q-item";
    row.innerHTML = `
      <div class="active-q-meta">
        <strong>Do you also have ${formatSymName(item.sym)}?</strong>
      </div>
      <div class="btn-group">
        <button type="button" class="btn-q-icon" data-ans="yes" aria-label="Yes">&#10003;</button>
        <button type="button" class="btn-q-icon" data-ans="no" aria-label="No">&#10005;</button>
      </div>
    `;
    row.querySelector('[data-ans="yes"]').addEventListener("click", () => {
      state.selectedSymptoms.add(item.sym);
      renderSymptomSuggestions();
      recompute();
    });
    row.querySelector('[data-ans="no"]').addEventListener("click", () => {
      state.askedDismissed.add(item.sym);
      recompute();
    });
    list.appendChild(row);
  }
}

function readVitals() {
  return {
    weightKg: $("v-weight").value,
    heightCm: $("v-height").value,
    tempC: $("v-temp").value,
    hr: $("v-hr").value,
    sbp: $("v-sbp").value,
    dbp: $("v-dbp").value,
    spo2: $("v-spo2").value,
    rr: $("v-rr").value,
  };
}

function readLabs() {
  return {
    hb: $("l-hb").value,
    plt: $("l-plt").value,
    wbc: $("l-wbc").value,
    glucose: $("l-glu").value,
  };
}

function recompute() {
  const vitals = readVitals();
  const labs = readLabs();
  const bmi = computeBMI(vitals.weightKg, vitals.heightCm);
  $("bmi-badge").textContent = bmi ? `BMI: ${bmi.bmi} (${bmi.category})` : "BMI: n/a";

  const liveFromText = extractSymptomsFromText($("complaint-text").value);
  const effectiveSyms = new Set([...state.selectedSymptoms, ...liveFromText]);
  const sortedProbs = predictSymptomProbs(effectiveSyms);
  renderActiveQuestions(sortedProbs, effectiveSyms);

  const selected = Array.from(effectiveSyms);
  const assessment = combineTriageDecision({
    selectedSymptoms: selected,
    topDifferentials: sortedProbs,
    vitals,
    labs,
    history: state.history,
  });
  assessment.selectedSymptoms = selected;
  assessment.vitals = vitals;
  assessment.labs = labs;
  assessment.patient = {
    name: $("p-name").value.trim(),
    dob: $("p-dob").value.trim(),
    age: $("p-age").value.trim(),
  };
  assessment.complaintText = $("complaint-text").value.trim();
  assessment.nlpSummary = state.tfidfPack ? scoreFreeTextTier2(assessment.complaintText).map((r) => `${r.disease} (${Math.round(r.prob * 100)}%)`).join(" · ") : "";
  assessment.historySnapshot = [...state.history].slice(-5);
  assessment.ocrRawExcerpt = state.ocrRawExcerpt;
  state.lastAssessment = assessment;

  $("tel-symptoms").textContent = String(selected.length);
  $("tel-news2").textContent = String(assessment.news2.score);
  $("tel-trend").textContent = String(assessment.velocity.reasons.length);

  saveDraft();
  renderTriageSummary(assessment);
}

function renderTriageSummary(assessment) {
  const banner = $("urgency-banner");
  const title = $("urgency-title");
  const sub = $("urgency-sub");
  const shape = $("urgency-shape");
  const hasInput =
    assessment.selectedSymptoms.length > 0 ||
    Object.values(assessment.vitals || {}).some((v) => String(v ?? "").trim() !== "") ||
    Object.values(assessment.labs || {}).some((v) => String(v ?? "").trim() !== "");

  if (!hasInput) {
    banner.className = "acuity-card tier-idle";
    title.textContent = state.lang === "id" ? "Menunggu input" : "Awaiting input";
    sub.textContent = state.lang === "id"
      ? "Masukkan gejala, tanda vital, atau hasil lab untuk mulai triase."
      : "Enter symptoms, vital signs, or lab values to begin triage.";
    shape.innerHTML = `<circle cx="14" cy="14" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><line x1="10" y1="14" x2="18" y2="14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`;
  } else {
    banner.className = `acuity-card tier-${assessment.tier}`;

    if (assessment.tier === "urgent") {
      title.textContent = state.lang === "id" ? "Segera ke IGD" : "Urgent: seek ER care";
      sub.textContent = state.lang === "id"
        ? "Terdeteksi tanda bahaya klinis atau nilai lab kritis. Jangan tunda pemeriksaan darurat."
        : "Critical vital, symptom, or lab red flags triggered. Do not wait for a routine visit.";
      shape.innerHTML = `<polygon points="10,4 18,4 24,10 24,18 18,24 10,24 4,18 4,10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><line x1="14" y1="9.5" x2="14" y2="15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="14" cy="18.5" r="1.2" fill="currentColor"/>`;
    } else if (assessment.tier === "prompt") {
      title.textContent = state.lang === "id" ? "Periksa ke klinik hari ini" : "Prompt clinic visit";
      sub.textContent = state.lang === "id"
        ? "Ada perubahan tren atau parameter di luar rentang normal yang perlu evaluasi dokter."
        : "Moderate vital, lab, or 48h trend changes merit same-day clinical review.";
      shape.innerHTML = `<polygon points="14,4.5 24.5,22.5 3.5,22.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><line x1="14" y1="10.5" x2="14" y2="15.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="14" cy="19" r="1.2" fill="currentColor"/>`;
    } else {
      title.textContent = state.lang === "id" ? "Pantau rutin di rumah" : "Routine monitor";
      sub.textContent = state.lang === "id"
        ? "Belum ada tanda bahaya akut pada tanda vital atau hasil lab saat ini."
        : "No acute vital or lab red flags detected at this time.";
      shape.innerHTML = `<circle cx="14" cy="14" r="9.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M10.2 14.3l2.6 2.6 5.2-5.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
  }

  const trigList = $("trigger-list");
  trigList.innerHTML = "";
  const allFlags = [...assessment.reasons, ...assessment.news2.flags.map((f) => f.code)];
  const uniqFlags = Array.from(new Set(allFlags));
  if (uniqFlags.length === 0) {
    trigList.innerHTML = `<li class="muted-sm">${state.lang === "id" ? "Belum ada tanda bahaya kritis terdeteksi." : "No acute clinical red flags triggered."}</li>`;
  } else {
    for (const msg of uniqFlags) {
      const li = document.createElement("li");
      li.textContent = msg;
      trigList.appendChild(li);
    }
  }

  const diffBox = $("differential-box");
  diffBox.innerHTML = "";
  if (assessment.abstained) {
    diffBox.innerHTML = `<div class="abstention-note"><strong>Honest Abstention:</strong> ${
      state.lang === "id"
        ? "Gejala masih terlalu sedikit atau ambigu. Pilih minimal 2 sampai 3 gejala agar sistem tidak menebak sembarangan."
        : "Symptoms are too sparse or ambiguous. Add at least 2 to 3 specific symptoms or answer follow-up questions before ranking differentials."
    }</div>`;
  } else {
    for (const d of assessment.topDifferentials) {
      const pct = Math.round(d.prob * 100);
      const row = document.createElement("div");
      row.className = "diff-row";
      row.innerHTML = `
        <div class="diff-row-head"><span>${d.disease}</span><span class="num-tab">${pct}%</span></div>
        <div class="diff-bar-track"><div class="diff-bar-fill" style="width:${pct}%"></div></div>
      `;
      diffBox.appendChild(row);
    }
  }
}

function saveCurrentCheckin() {
  const vitals = readVitals();
  const labs = readLabs();
  const entry = {
    timestamp: Date.now(),
    vitals,
    labs,
    news2: state.lastAssessment?.news2?.score ?? 0,
  };
  state.history.push(entry);
  state.history = state.history.slice(-12);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
  renderHistory();
  recompute();
  setFeedback("Check-in saved locally in browser storage.");
}

function calcAgeFromDob(dobStr) {
  if (!dobStr) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobStr);
  if (!m) return "";
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const now = new Date();
  let yrs = now.getFullYear() - y;
  if (now.getMonth() < mo || (now.getMonth() === mo && now.getDate() < d)) yrs--;
  return yrs >= 0 && yrs <= 125 ? String(yrs) : "";
}

function formatPatientMeta(p) {
  const dob = p?.dob ? (() => {
    const dt = new Date(`${p.dob}T00:00:00`);
    return Number.isNaN(dt.getTime()) ? p.dob : dt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  })() : "-";
  return {
    name: p?.name || "Not provided",
    age: p?.age ? `${p.age} Years` : "-",
    dob,
  };
}

function saveDraft() {
  try {
    const fields = {};
    for (const id of FORM_FIELD_IDS) {
      if ($(id)) fields[id] = $(id).value;
    }
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      fields,
      selected: [...state.selectedSymptoms],
      dismissed: [...state.askedDismissed],
      ocrRawExcerpt: state.ocrRawExcerpt,
      activeMode: state.activeMode,
    }));
  } catch {
    
  }
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (draft.fields) {
      for (const id of FORM_FIELD_IDS) {
        if ($(id) && typeof draft.fields[id] === "string") $(id).value = draft.fields[id];
      }
      const ct = $("complaint-text");
      if (ct && ct.value) {
        ct.style.height = "auto";
        ct.style.height = `${ct.scrollHeight}px`;
      }
    }
    if (Array.isArray(draft.selected)) state.selectedSymptoms = new Set(draft.selected);
    if (Array.isArray(draft.dismissed)) state.askedDismissed = new Set(draft.dismissed);
    if (typeof draft.ocrRawExcerpt === "string" && draft.ocrRawExcerpt) {
      state.ocrRawExcerpt = draft.ocrRawExcerpt;
      if ($("ocr-raw-text")) $("ocr-raw-text").textContent = draft.ocrRawExcerpt;
    }
    if (draft.activeMode === "quick" || draft.activeMode === "full") {
      state.activeMode = draft.activeMode;
    }
  } catch {
    
  }
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function renderHistory() {
  const box = $("history-list");
  $("history-count").textContent = `${state.history.length} entries`;
  box.innerHTML = "";
  if (state.history.length === 0) {
    box.innerHTML = `<p class="muted-sm">No local check-ins saved yet.</p>`;
    return;
  }
  for (const h of [...state.history].reverse()) {
    const dt = new Date(h.timestamp).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    const row = document.createElement("div");
    row.className = "history-row num-tab";
    row.innerHTML = `<span>${dt}</span><span>Temp ${h.vitals?.tempC || "n/a"}°C, HR ${h.vitals?.hr || "n/a"}, SpO2 ${h.vitals?.spo2 || "n/a"}%, PLT ${h.labs?.plt || "n/a"}</span>`;
    box.appendChild(row);
  }
}

async function processLabImage(input) {
  const statusRow = $("ocr-status-row");
  const statusText = $("ocr-status-text");
  const prog = $("ocr-progress");
  const warn = $("ocr-warning");
  statusRow.hidden = false;
  warn.hidden = true;
  prog.value = 10;

  try {
    const { runLabOCR } = await import("./ocr_engine.js");
    const res = await runLabOCR(input, (m) => {
      statusText.textContent = `Offline OCR: ${m.status}`;
      if (typeof m.progress === "number") prog.value = Math.round(m.progress * 100);
    });
    prog.value = 100;
    statusText.textContent = `Completed offline in ${res.latencyMs} ms (mean OCR confidence: ${res.confidence}%)`;
    $("ocr-raw-text").textContent = res.rawText || "(No text recognized)";
    state.ocrRawExcerpt = res.rawText;

    if (res.lowConfidence) {
      warn.hidden = false;
      warn.textContent = `Low OCR confidence (${res.confidence}%). Verify or manually type the 4 values below before relying on red flags.`;
    }

    const fieldMap = [
      ["hb", "l-hb", "trace-hb"],
      ["plt", "l-plt", "trace-plt"],
      ["wbc", "l-wbc", "trace-wbc"],
      ["glucose", "l-glu", "trace-glu"],
    ];
    for (const [k, inputId, traceId] of fieldMap) {
      if (res.values[k] !== null) $(inputId).value = res.values[k];
      $(traceId).textContent = res.evidence[k] ? `OCR trace: "${res.evidence[k]}"` : "OCR trace: not found (enter manually if listed)";
    }
    recompute();
  } catch (err) {
    statusText.textContent = `OCR error: ${err.message}`;
  }
}

function buildSampleLabCanvas({ blurry = false }) {
  const c = document.createElement("canvas");
  c.width = 900;
  c.height = 520;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, c.width, c.height);
  if (blurry) {
    const grad = ctx.createLinearGradient(0, 0, 900, 520);
    grad.addColorStop(0, "#D9D9D9");
    grad.addColorStop(1, "#FAFAFA");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.translate(450, 260);
    ctx.rotate(0.05);
    ctx.translate(-450, -260);
    ctx.filter = "blur(1.2px)";
  }
  ctx.fillStyle = "#111827";
  ctx.font = "bold 26px Arial";
  ctx.fillText("LABORATORIUM KLINIK MANDIRI - HEMATOLOGI", 48, 66);
  ctx.font = "22px Courier New";
  const rows = blurry
    ? [
        "Hb (Hemoglobin)      : 10,4 g/dL",
        "Leukosit (WBC)       : 3.400 /uL",
        "Trombosit (PLT)      : 86.000 /uL",
        "Glukosa Sewaktu (GDS): 118 mg/dL",
      ]
    : [
        "Hemoglobin (Hb)      : 11,8 g/dL      (12.0 - 16.0)",
        "Leukosit (WBC)       : 3.600 /uL      (4.000 - 10.000)",
        "Trombosit (PLT)      : 88.000 /uL     (150.000 - 450.000)",
        "Glukosa Sewaktu (GDS): 112 mg/dL      (< 200)",
      ];
  rows.forEach((line, i) => ctx.fillText(line, 56, 150 + i * 64));
  return c;
}

function resetAll() {
  state.selectedSymptoms.clear();
  state.askedDismissed.clear();
  state.ocrRawExcerpt = "";
  FORM_FIELD_IDS.forEach((id) => {
    $(id).value = "";
  });
  $("complaint-text").style.height = "";
  ["trace-hb", "trace-plt", "trace-wbc", "trace-glu"].forEach((id) => {
    $(id).textContent = "OCR trace: none yet";
  });
  $("ocr-raw-text").textContent = "No lab image scanned yet.";
  $("ocr-warning").hidden = true;
  $("ocr-status-row").hidden = true;
  localStorage.removeItem(DRAFT_KEY);
  renderSymptomSuggestions();
  recompute();
}

function setFeedback(msg) {
  $("action-feedback").textContent = msg;
}

init();
