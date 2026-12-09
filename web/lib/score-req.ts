// İlan isteklerinin (job_analysis requirements) kişi profiline göre tek tek değerlendirilmesi: karşılıyor mu + tek cümlelik Türkçe neden.
// Saf fonksiyonlar. Puanın "Beceri ve istekler" bileşeni (lib/score.ts) ve eşleşme raporunun onay listesi aynı satırlardan beslenir.
import { EDU_IDS, flat, type Requirement } from "./job-analysis";
import type { ProfileCtx } from "./score";
import { EDU_LEVELS, langLabel } from "./score-parse";
import { norm } from "./seniority";
import { skillName } from "./skills";

export type ReqStatus = "ok" | "missing" | "unknown";
export type ReqLine = Pick<Requirement, "kind" | "text" | "quote" | "must"> & { status: ReqStatus; reason: string };
/** Değerlendirme için profilden gereken alanlar (ProfileCtx'in alt kümesi; testte kolay kurulsun). */
export type ReqProfile = Pick<ProfileCtx, "skills" | "userYears" | "yearsEstimated" | "eduLevel" | "degrees" | "langs" | "remoteOk" | "factsText">;

/** "3", "2,5"; Türkçe ondalık. */
export const fmtNum = (n: number): string => n.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
const round1 = (n: number) => Math.round(n * 10) / 10;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** `hay` (flat) içinde `needle` sözcük sınırıyla geçiyor mu; büyük/küçük harf duyarsız. */
export function mentions(hay: string, needle: string): boolean {
  const n = flat(needle);
  return n.length >= 2 && new RegExp(`(?<![\\p{L}\\p{N}])${esc(n)}(?![\\p{L}\\p{N}])`, "u").test(hay);
}

// ---- Eğitim bölümü ----
// shortcut: yazılım/BT'ye yakın bölümler küçük sabit tablo (bilgisayar, yazılım, bilişim, elektrik-elektronik); başka meslekler için ESCO/ISCO tabanlı eşleme gelince değişecek.
const NEAR_SOFTWARE = /(bilgisayar|yazilim|bilisim|computer|software|informati|elektrik|elektronik|electrical|electronic)/;
const DEPT_STOP = new Set(["muhendisligi", "muhendislik", "engineering", "bolumu", "bolumleri", "fakultesi", "bilimleri", "bilim", "science", "sciences", "lisans", "bachelor", "bsc", "master", "msc", "degree", "and", "ilgili", "the", "bolum"]);
const deptWords = (s: string): string[] => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !DEPT_STOP.has(w));

type DeptMatch = { kind: "same" | "near" | "other" | "unknown" | "generic"; degree: string };
/** İlanın istediği bölüm, kişinin eğitim kayıtlarındaki bölümlerle: aynı sözcük = same; ikisi de yazılım/BT'ye yakın = near; farklı = other; kayıtta bölüm yok = unknown; ilan bölümü genel ("Mühendislik") = generic. */
export function departmentMatch(degrees: string[], dept: string): DeptMatch {
  const want = deptWords(dept);
  const first = degrees[0] ?? "";
  if (!want.length) return { kind: "generic", degree: first };
  const have = degrees.filter((d) => deptWords(d).length);
  if (!have.length) return { kind: "unknown", degree: first };
  const same = have.find((d) => deptWords(d).some((w) => want.includes(w)));
  if (same) return { kind: "same", degree: same };
  const near = NEAR_SOFTWARE.test(norm(dept)) && have.find((d) => NEAR_SOFTWARE.test(norm(d)));
  return near ? { kind: "near", degree: near } : { kind: "other", degree: have[0] };
}

const clip = (s: string, n = 48) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function education(p: ReqProfile, r: Requirement): [ReqStatus, string] {
  const lvl = r.level ? EDU_IDS.indexOf(r.level) : -1;
  const levelOk = lvl >= 0 && p.eduLevel !== null ? p.eduLevel >= lvl : null;
  if (levelOk === false) return ["missing", `İlan ${EDU_LEVELS[lvl]} istiyor; sende ${EDU_LEVELS[p.eduLevel!]} var.`];
  const d = r.department ? departmentMatch(p.degrees, r.department) : null;
  if (d?.kind === "other") return ["missing", `İlan ${r.department} mezunu istiyor; sen ${clip(d.degree)}.`];
  if (d?.kind === "near") return ["ok", `${clip(d.degree)}, ${r.department} ile yakın alan sayılır.`];
  if (d?.kind === "same") return ["ok", `Eğitimin (${clip(d.degree)}) ilanla uyumlu.`];
  if (levelOk) return ["ok", `İlan ${EDU_LEVELS[lvl]} istiyor; sende var.`];
  return ["unknown", p.degrees.length || p.eduLevel !== null ? "Profilindeki eğitim bilgisi karşılaştırmaya yetmiyor." : "Profilinde eğitim bilgisi yok."];
}

const NO_INFO = "Profilinde bilgi yok.";

/** Tek isteği profile göre değerlendirir. */
export function evalRequirement(p: ReqProfile, r: Requirement): ReqLine {
  const [status, reason] = ((): [ReqStatus, string] => {
    switch (r.kind) {
      case "skill": {
        const hit = r.skillIds?.find((id) => p.skills.has(id));
        if (hit !== undefined) return ["ok", `Profilinde ${skillName(hit)} var.`];
        if (r.skillIds?.length) return ["missing", `Profilinde ${r.text} yok.`];
        return mentions(p.factsText, r.text) ? ["ok", `Profilinde ${r.text} geçiyor.`] : ["missing", `Profilinde ${r.text} bulunamadı.`];
      }
      case "experience": {
        if (r.years === undefined) return ["unknown", "İlanın istediği yıl belli değil."];
        const have = `sende ${fmtNum(round1(p.userYears))} yıl var${p.yearsEstimated ? " (seviyenden tahmin)" : ""}`;
        return [p.userYears >= r.years ? "ok" : "missing", `İlan en az ${r.years} yıl istiyor; ${have}.`];
      }
      case "education":
        return education(p, r);
      case "language": {
        const label = r.lang ? langLabel(r.lang) : r.text;
        if ((r.lang && p.langs.has(r.lang)) || mentions(p.factsText, r.text)) return ["ok", `İlan ${label} istiyor; profilinde var.`];
        // Sözlükte olmayan dil adı (langLabel kimliği aynen döndürür) karşılaştırılamaz.
        return r.lang && langLabel(r.lang) !== r.lang ? ["missing", `İlan ${label} istiyor; profilinde yok.`] : ["unknown", NO_INFO];
      }
      case "work_mode":
        if (/(uzaktan|remote)/.test(norm(r.text))) return p.remoteOk ? ["ok", "Uzaktan çalışmaya açıksın."] : ["missing", "Profilinde uzaktan çalışma kapalı."];
        return mentions(p.factsText, r.text) ? ["ok", "Profilinde geçiyor."] : ["unknown", NO_INFO];
      default: // certificate, license, location, other
        return mentions(p.factsText, r.text) ? ["ok", `Profilinde ${r.text} geçiyor.`] : ["unknown", NO_INFO];
    }
  })();
  return { kind: r.kind, text: r.text, quote: r.quote, must: r.must, status, reason };
}

/** Satırlar; "0 yıl deneyim" (deneyim aranmıyor) gerçek bir istek değildir, atlanır. */
export const evalRequirements = (p: ReqProfile, rs: Requirement[]): ReqLine[] => rs.filter((r) => !(r.kind === "experience" && r.years === 0)).map((r) => evalRequirement(p, r));

const POINTS: Record<ReqStatus, number> = { ok: 1, unknown: 0.5, missing: 0 };
/** İstek kapsaması 0–1: zorunlu `mustBoost` kat, tercih 1; karşılanan 1, bilinmeyen yarım, eksik 0. İstek yoksa null (nötr). */
export function coverage(lines: Pick<ReqLine, "must" | "status">[], mustBoost: number): number | null {
  let got = 0;
  let all = 0;
  for (const l of lines) {
    const w = l.must ? mustBoost : 1;
    all += w;
    got += w * POINTS[l.status];
  }
  return all ? got / all : null;
}
