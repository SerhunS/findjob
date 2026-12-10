// Admin "Sağlık" sayfasının saf mantığı: eşikler, durum, genel skor, yapılacaklar. Veritabanına dokunmaz (test edilebilir).
export type Status = "ok" | "warn" | "bad";
export const STATUS_LABEL: Record<Status, string> = { ok: "İyi", warn: "Dikkat", bad: "Sorun" };

/** Tek yerde tüm eşikler. higher: "yüksek değer kötü" (oran/sayı); lower: "düşük değer kötü" (doğruluk). */
export const THRESHOLDS = {
  unknownSeniorityPct: { dir: "higher", warn: 20, bad: 40 },
  noDescriptionPct: { dir: "higher", warn: 15, bad: 35 },
  noLocationPct: { dir: "higher", warn: 10, bad: 25 },
  remoteTrUnknownPct: { dir: "higher", warn: 30, bad: 60 },
  noDisplayNamePct: { dir: "higher", warn: 5, bad: 20 },
  stalePct: { dir: "higher", warn: 10, bad: 30 }, // 3 günden uzun süredir görülmeyen açık ilanlar
  incompleteProfilePct: { dir: "higher", warn: 30, bad: 60 },
  precision: { dir: "lower", warn: 0.9, bad: 0.8 },
  recall: { dir: "lower", warn: 0.8, bad: 0.65 },
  labeledAccuracy: { dir: "lower", warn: 0.85, bad: 0.7 },
  cronSeconds: { dir: "higher", warn: 240, bad: 300 },
  collectAgeHours: { dir: "higher", warn: 36, bad: 72 },
  userUsagePct: { dir: "higher", warn: 80, bad: 100 },
} as const;
export type ThresholdKey = keyof typeof THRESHOLDS;
export const MIN_LABELS_FOR_ACCURACY = 5; // bundan az etiketle doğruluk hesaplanmaz (güvenilmez)
export const STALE_DAYS = 3;
export const SAMPLE_SIZE = 50;

export function statusOf(key: ThresholdKey, v: number | null): Status | null {
  if (v == null || Number.isNaN(v)) return null;
  const t = THRESHOLDS[key];
  if (t.dir === "higher") return v >= t.bad ? "bad" : v >= t.warn ? "warn" : "ok";
  return v < t.bad ? "bad" : v < t.warn ? "warn" : "ok";
}
const worst = (xs: (Status | null)[]): Status | null => {
  const k = xs.filter((x): x is Status => x != null);
  return k.length === 0 ? null : k.includes("bad") ? "bad" : k.includes("warn") ? "warn" : "ok";
};
export const pct = (n: number, d: number) => (d > 0 ? (n / d) * 100 : 0);
export const fmtPct = (v: number) => `%${v.toFixed(v >= 10 || v === 0 ? 0 : 1).replace(".", ",")}`;

export type SourceJobStat = { source: string; total: number; unknownSeniority: number; noDescription: number; noLocation: number; remote: number; remoteTrUnknown: number; stale: number };
export type SeniorityBySource = { source: string; total: number; unknown: number };
export type SourceRunInfo = { source: string; lastSuccessAt: Date | null; lastError: string | null; lastErrorAt: Date | null };
export type AccuracyRow = { kind: string; labeled: number; correct: number };
export type EvalSummary = { precision: number; recall: number; ads: number; generatedAt: string } | null;

export type HealthData = {
  jobs: {
    open: number;
    bySource: SourceJobStat[];
    bySenioritySource: SeniorityBySource[];
    duplicateClusters: number;
    /** Kopyalar tek sayılınca açık ilan (ham sayı `open`). */
    unique: number;
    companiesTotal: number;
    companiesNoDisplayName: number;
    runs: SourceRunInfo[];
    /** İlan analizi (lib/job-analysis-db): açık ilanlarda YZ / kural / eksik (analizsiz ya da bayat) sayısı. */
    analysis?: { ai: number; rules: number; missing: number };
  };
  accuracy: { eval: EvalSummary; rows: AccuracyRow[] };
  users: { count: number; limit: number; noFacts: number; noSkills: number; noCv: number; docs7d: number; aiToday: number; studentsTotal: number; studentsVerified: number };
  infra: {
    commit: string | null;
    dbBytes: number;
    rows: { job: number; jobClosed: number; company: number; user: number; document: number; collectRun: number };
    cron: { at: Date; seconds: number } | null;
    lastRunAt: Date | null;
    apiErrors: { source: string; error: string }[];
  };
  now: Date;
};

export type Metric = { key: string; label: string; value: number | null; text: string; status: Status | null };
export type Section = { id: "ilan" | "dogruluk" | "kullanici" | "altyapi"; title: string; explain: string; status: Status | null; score: number | null; metrics: Metric[] };
export type Todo = { section: string; status: Status; text: string };
export type Health = { score: number | null; status: Status | null; sections: Section[]; todos: Todo[] };

const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const accuracyOf = (r: AccuracyRow[], prefix: string) => {
  const rs = r.filter((x) => x.kind === prefix || x.kind.startsWith(prefix + ":"));
  const l = total(rs.map((x) => x.labeled));
  return l >= MIN_LABELS_FOR_ACCURACY ? total(rs.map((x) => x.correct)) / l : null;
};
const m = (key: string, label: string, value: number | null, text: string, th: ThresholdKey | null): Metric => ({ key, label, value, text, status: th ? statusOf(th, value) : null });

/**
 * Genel skor (0-100): her bölümün skoru = bölümdeki ölçütlerin puan ortalaması (İyi 100, Dikkat 60, Sorun 20; durumu olmayan ölçüt sayılmaz).
 * Genel skor = bölüm skorlarının ağırlıklı ortalaması (ilan verisi 40, doğruluk 25, altyapı 20, kullanıcı 15); verisi olmayan bölüm dışarıda kalır, ağırlıklar yeniden ölçeklenir.
 * Durum: >= 80 İyi, >= 55 Dikkat, altı Sorun.
 */
export const POINTS: Record<Status, number> = { ok: 100, warn: 60, bad: 20 };
export const SECTION_WEIGHT: Record<Section["id"], number> = { ilan: 40, dogruluk: 25, altyapi: 20, kullanici: 15 };
export const SCORE_BANDS = { ok: 80, warn: 55 };

export function overall(sections: Section[]): { score: number | null; status: Status | null } {
  const s = sections.filter((x) => x.score != null);
  const w = total(s.map((x) => SECTION_WEIGHT[x.id]));
  if (w === 0) return { score: null, status: null };
  const score = Math.round(total(s.map((x) => x.score! * SECTION_WEIGHT[x.id])) / w);
  return { score, status: score >= SCORE_BANDS.ok ? "ok" : score >= SCORE_BANDS.warn ? "warn" : "bad" };
}
const sectionScore = (ms: Metric[]) => {
  const k = ms.filter((x) => x.status);
  return k.length ? Math.round(total(k.map((x) => POINTS[x.status!])) / k.length) : null;
};
const section = (id: Section["id"], title: string, explain: string, metrics: Metric[]): Section => ({ id, title, explain, metrics, status: worst(metrics.map((x) => x.status)), score: sectionScore(metrics) });

export function computeHealth(d: HealthData): Health {
  const { jobs, users, infra } = d;
  const sum = (f: (s: SourceJobStat) => number) => total(jobs.bySource.map(f));
  const remote = sum((s) => s.remote);
  const ilan = section("ilan", "İlan verisi", "Açık ilanların eksiksiz ve taze olup olmadığını ölçer; eksik veri eşleşme ve filtre kalitesini düşürür.", [
    m("unknown", "Seviyesi belirsiz", pct(sum((s) => s.unknownSeniority), jobs.open), "", "unknownSeniorityPct"),
    m("nodesc", "Açıklaması yok", pct(sum((s) => s.noDescription), jobs.open), "", "noDescriptionPct"),
    m("noloc", "Konum kodu yok", pct(sum((s) => s.noLocation), jobs.open), "", "noLocationPct"),
    m("trunk", "Uzaktan, TR uygunluğu belirsiz", pct(sum((s) => s.remoteTrUnknown), remote), "", "remoteTrUnknownPct"),
    m("noname", "Okunur adı olmayan firma", pct(jobs.companiesNoDisplayName, jobs.companiesTotal), "", "noDisplayNamePct"),
    m("stale", `${STALE_DAYS} gündür görülmeyen`, pct(sum((s) => s.stale), jobs.open), "", "stalePct"),
  ]);
  for (const x of ilan.metrics) x.text = fmtPct(x.value ?? 0);

  const ev = d.accuracy.eval;
  const sAcc = accuracyOf(d.accuracy.rows, "seniority");
  const lAcc = accuracyOf(d.accuracy.rows, "location");
  const dogruluk = section("dogruluk", "Doğruluk", "Beceri çıkarımı ve elle etiketlenen örneklemlerle sistemin ne kadar doğru çalıştığını ölçer.", [
    m("precision", "Beceri precision", ev?.precision ?? null, ev ? fmtPct(ev.precision * 100) : "değerlendirme yok", "precision"),
    m("recall", "Beceri recall", ev?.recall ?? null, ev ? fmtPct(ev.recall * 100) : "değerlendirme yok", "recall"),
    m("sacc", "Seviye doğruluğu (örneklem)", sAcc, sAcc == null ? "yeterli etiket yok" : fmtPct(sAcc * 100), "labeledAccuracy"),
    m("lacc", "Konum doğruluğu (örneklem)", lAcc, lAcc == null ? "yeterli etiket yok" : fmtPct(lAcc * 100), "labeledAccuracy"),
  ]);

  const noProfile = pct(Math.max(users.noFacts, users.noSkills, users.noCv), users.count);
  const kullanici = section("kullanici", "Kullanıcı tarafı", "Üyelerin profillerini tamamlayıp tamamlamadığını ve kotaların durumunu gösterir.", [
    m("limit", "Kullanıcı doluluğu", pct(users.count, users.limit), `${users.count}/${users.limit}`, "userUsagePct"),
    m("incomplete", "Eksik profil (en kötü ölçüt)", noProfile, fmtPct(noProfile), "incompleteProfilePct"),
  ]);

  const cronS = infra.cron?.seconds ?? null;
  const ageH = infra.lastRunAt ? (d.now.getTime() - infra.lastRunAt.getTime()) / 3_600_000 : null;
  const altyapi = section("altyapi", "Altyapı", "Gece taramasının zamanında ve süre sınırı içinde bittiğini, kaynakların hatasız çalıştığını izler.", [
    m("cron", "Cron süresi (sınır 300 sn)", cronS, cronS == null ? "kayıt yok" : `${Math.round(cronS)} sn`, "cronSeconds"),
    m("age", "Son taramadan beri", ageH, ageH == null ? "tarama kaydı yok" : `${Math.round(ageH)} saat`, "collectAgeHours"),
    { key: "apierr", label: "LinkedIn/JSearch/Apify hatası", value: infra.apiErrors.length, text: String(infra.apiErrors.length), status: infra.apiErrors.length ? "warn" : "ok" },
  ]);
  const sections = [ilan, dogruluk, kullanici, altyapi];
  return { ...overall(sections), sections, todos: buildTodos(d, sections) };
}

const BAD_FIRST = (a: Todo, b: Todo) => (a.status === b.status ? 0 : a.status === "bad" ? -1 : 1);

/** Dikkat/Sorun durumundaki ölçütlerden Türkçe yapılacaklar üretir (Sorun önce). */
export function buildTodos(d: HealthData, sections: Section[]): Todo[] {
  const out: Todo[] = [];
  const st = (id: Section["id"], key: string) => sections.find((s) => s.id === id)!.metrics.find((x) => x.key === key)!;
  // Kaynak bazlı: belirsiz seviye oranı en yüksek kaynak (>= 20 ilan)
  const unknown = st("ilan", "unknown");
  if (unknown.status && unknown.status !== "ok") {
    const worstSrc = [...d.jobs.bySource].filter((s) => s.total >= 20).sort((a, b) => pct(b.unknownSeniority, b.total) - pct(a.unknownSeniority, a.total))[0];
    const name = worstSrc ? srcFamily(worstSrc.source) : null;
    out.push({ section: "İlan verisi", status: unknown.status, text: worstSrc ? `${name} ilanlarının ${fmtPct(pct(worstSrc.unknownSeniority, worstSrc.total))}'inin seviyesi belirsiz — yapay zekâ adımı bu gece çalışacak.` : `İlanların ${unknown.text}'inin seviyesi belirsiz — yapay zekâ adımı bu gece çalışacak.` });
  }
  const txt: [Section["id"], string, string, (v: string) => string][] = [
    ["ilan", "nodesc", "İlan verisi", (v) => `İlanların ${v}'inin açıklaması yok — Tarama sayfasında "Açıklamaları tamamla" düğmesini çalıştır.`],
    ["ilan", "noloc", "İlan verisi", (v) => `İlanların ${v}'inde konum kodu yok — konum sözlüğünü genişlet veya "db:backfill-geo" çalıştır.`],
    ["ilan", "trunk", "İlan verisi", (v) => `Uzaktan ilanların ${v}'inde Türkiye'den başvurulabilirlik belirsiz — kural listesini gözden geçir.`],
    ["ilan", "noname", "İlan verisi", (v) => `Firmaların ${v}'inin okunur adı yok — "db:backfill-names" çalıştır.`],
    ["ilan", "stale", "İlan verisi", (v) => `Açık ilanların ${v}'i ${STALE_DAYS} günden uzun süredir görülmedi — tarama sorunlarına bak.`],
    ["dogruluk", "precision", "Doğruluk", (v) => `Beceri çıkarımı precision ${v}; hedefin altında — yanlış çıkarımları fixture farklarından incele.`],
    ["dogruluk", "recall", "Doğruluk", (v) => `Beceri çıkarımı recall ${v}; hedefin altında — eksik beceri eşlemelerini sözlüğe ekle.`],
    ["dogruluk", "sacc", "Doğruluk", (v) => `Seviye örneklem doğruluğu ${v} — kaynak bazlı tabloya bakıp kuralı düzelt.`],
    ["dogruluk", "lacc", "Doğruluk", (v) => `Konum örneklem doğruluğu ${v} — yanlış çözülen konumları konum sözlüğüne ekle.`],
    ["kullanici", "limit", "Kullanıcı tarafı", (v) => `Kullanıcı sınırına yaklaşıldı (${v}) — gerekirse sınırı artır.`],
    ["kullanici", "incomplete", "Kullanıcı tarafı", (v) => `Üyelerin ${v}'i profilini tamamlamamış (gerçek/beceri/CV eksik) — üyelere hatırlat.`],
    ["altyapi", "cron", "Altyapı", (v) => `Cron ${v} sürdü; 300 sn sınırına yakın — kaynakları böl veya süre payını azalt.`],
    ["altyapi", "age", "Altyapı", (v) => `Son tarama ${v} önce çalıştı — cron'un çalıştığını kontrol et.`],
  ];
  for (const [sec, key, title, f] of txt) {
    const x = st(sec, key);
    if (x.status && x.status !== "ok") out.push({ section: title, status: x.status, text: f(x.text) });
  }
  for (const e of d.infra.apiErrors) out.push({ section: "Altyapı", status: "warn", text: `${e.source} son taramada hata verdi: ${e.error}` });
  if (d.accuracy.eval == null) out.push({ section: "Doğruluk", status: "warn", text: "Beceri değerlendirmesi sonucu yok — `npm run test:unit` çalıştırıp eval-summary.json'u commit et." });
  return out.sort(BAD_FIRST);
}

/** "lever:acme" -> "Lever"; "kariyer.net" -> "Kariyer.net". */
export function srcFamily(source: string) {
  const f = source.split(":")[0];
  return f.charAt(0).toUpperCase() + f.slice(1);
}

/** Etiket doğru mu? Seviye: birebir. Konum: kodlar (virgülle ayrılmış) küme olarak eşit, büyük/küçük harf yok sayılır. */
export function isCorrect(kind: string, predicted: string, actual: string) {
  if (kind === "location") {
    const s = (x: string) => [...new Set(x.split(/[,;]/).map((t) => t.trim().toLowerCase()).filter(Boolean))].sort().join(",");
    return s(predicted) === s(actual);
  }
  return predicted === actual;
}
export const kindOf = (kind: string) => kind.split(":")[0];

/** Çalıştırmalardan kaynak başına son başarı ve son hata. runs: yeniden eskiye sıralı. */
export function perSourceRuns(runs: { startedAt: Date; sources: { name: string; error?: string }[] }[]): SourceRunInfo[] {
  const map = new Map<string, SourceRunInfo>();
  for (const r of runs)
    for (const s of r.sources) {
      const i = map.get(s.name) ?? { source: s.name, lastSuccessAt: null, lastError: null, lastErrorAt: null };
      if (s.error) { if (!i.lastErrorAt) { i.lastError = s.error; i.lastErrorAt = r.startedAt; } }
      else if (!i.lastSuccessAt) i.lastSuccessAt = r.startedAt;
      map.set(s.name, i);
    }
  return [...map.values()].sort((a, b) => a.source.localeCompare(b.source));
}

/** Örneklem türleri: veride görülen her seviye kaynağı + önceden etiketlenmiş türler + konum. */
export function sampleKinds(sources: string[], rows: AccuracyRow[]) {
  const k = new Set([...sources.map((s) => `seniority:${s}`), ...rows.map((r) => r.kind)]);
  k.delete("location");
  return [...[...k].sort(), "location"];
}

export const KIND_RE = /^(location|seniority:(field|years|title|desc|model|ai|user|yok))$/;
