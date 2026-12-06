// Bir CV belgesinin (CvDoc) ilana puanı. Yöntem: puanlayıcının bileşenleri aynen kullanılır (lib/score);
// yalnız CV'nin DEĞİŞEBİLEN girdileri CV içeriğinden okunur: beceri kümesi (-> "Beceri" bileşeni) ve metin sorgusu (-> BM25 "Metin" bileşeni).
// Rol, deneyim yılı, koşullar, tazelik profilden gelir; CV'yi uyarlamak bunları değiştirmez.
// Not: belge metni gerçeklerle aynı terimleri içerdiğinden genel CV puanı eşleşme raporuyla (gerçeklerden) hemen hemen aynıdır;
// CV'de biçimlenmiş ekler (GPA, sertifika kurumu/yılı) metne girdiği için en çok ±1 puan sapabilir.
import type { CvDoc } from "./cv-doc";
import { applyTextScores, buildProfileCtx, scoreJob, type FactRow, type JobCtx, type MatchResult, type ProfileCtx } from "./score";

const list = (s: string | undefined) => (s ? s.split(", ").filter(Boolean) : []);

/** CvDoc -> puanlayıcının okuduğu gerçek biçimi (yalnız beceri ve metin için; tarihler yok, yıl hesabına girmez). */
export function cvAsFacts(cv: CvDoc): FactRow[] {
  const f: FactRow[] = [];
  if (cv.summary) f.push({ kind: "summary", data: { text: cv.summary } });
  for (const e of cv.experience) f.push({ kind: "experience", data: { title: e.title, bullets: e.bullets, tech: list(e.tech) } });
  for (const k of cv.skills) f.push({ kind: "skill", data: { category: k.category, items: list(k.items) } });
  for (const p of cv.projects) f.push({ kind: "project", data: { name: p.name, description: "", bullets: p.bullets, tech: list(p.tech) } });
  for (const c of cv.certifications) f.push({ kind: "certificate", data: { name: c } });
  for (const e of cv.education) f.push({ kind: "education", data: { degree: e.degree.replace(/, GPA .*$/, ""), note: e.bullets.join(" ") } });
  return f;
}

/** `base` profil bağlamı, beceri kümesi ve metin sorgusu CV'den alınmış hâliyle. */
export function cvProfile(base: ProfileCtx, cv: CvDoc): ProfileCtx {
  const c = buildProfileCtx({ seniority: base.seniority, fields: base.fields, remoteOk: base.remoteOk, languages: [] }, cvAsFacts(cv), base.weights);
  return { ...base, skills: c.skills, query: c.query };
}

/** CV'nin `target` ilana puanı. `set`: BM25 karşılaştırma kümesi; `target`ı içermeli (metin puanı küme içinde normalleşir). Elenen ilanda null. */
export function scoreCvDoc(base: ProfileCtx, cv: CvDoc, target: JobCtx, set: JobCtx[]): MatchResult | null {
  const p = cvProfile(base, cv);
  applyTextScores(p, set); // textSim'i bu CV'ye göre yeniden yazar; her çağrıda baştan hesaplanır
  return scoreJob(p, target);
}
