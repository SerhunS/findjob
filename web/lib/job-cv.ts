// İlana özel CV (G3), sunucu tarafı. Genel CV = gerçekler + kullanıcının sırası; ilana özel CV onun kopyasından türer:
// onaylı beceriler gerçeklere eklenir, kayıtlar ve kayıt içi maddeler/teknolojiler ilgiye göre sıralanır; yapay zekâ açıksa maddeler, özet ve başlık satırı gerçeklerin sınırında
// yeniden yazılır (cv-tailor skill'i). Uyarlama yalnız job_cv'de yaşar; genel CV'ye ve gerçeklere (onaylı "Var" beceriler hariç) dokunulmaz.
import { and, asc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../db";
import { document, fact, job, jobCv, profile, user } from "../db/schema";
import { aiAvailable } from "./ai";
import { tailorCv, type TailorInput } from "./ai/skills/cv-tailor";
import { takeAiQuota } from "./ai-quota";
import { normalizeSectionOrder, type SectionKey } from "./cv-order";
import { buildCvDoc, chooseCvField, type CvDoc, type FactRow } from "./cv-doc";
import { scoreCvDoc, cvProfile } from "./cv-score";
import { applyTailor, breakdown, movedText, movedUp, rewrittenBullets, tailorOrder, type CvMarks, type IdFact } from "./cv-tailor";
import { cvBase, cvDocumentRows } from "./documents";
import { rulesAnalysis } from "./job-analysis";
import { loadAnalysis } from "./job-analysis-db";
import { markCvFactsChanged } from "./profile";
import { scoreJob } from "./score";
import { loadReportCtx } from "./score-data";
import { skillName } from "./skills";

const MAX_FACTS = 100; // profil/actions.ts ile aynı üst sınır

const rec = (d: unknown) => (d && typeof d === "object" ? (d as Record<string, unknown>) : {});
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

async function inputs(userId: string) {
  const [[u], [prof], facts] = await Promise.all([
    db.select({ name: user.name }).from(user).where(eq(user.id, userId)),
    db.select().from(profile).where(eq(profile.userId, userId)),
    db.select({ id: fact.id, kind: fact.kind, data: fact.data }).from(fact).where(eq(fact.userId, userId)).orderBy(asc(fact.sort), asc(fact.createdAt)),
  ]);
  return { name: u.name, prof, facts: facts as IdFact[] };
}

/** Genel CV: her üyenin gerçeklerinden ve sırasından türer (kayıt yok, her seferinde hesaplanır). Gerçek yoksa null. */
export async function generalCv(userId: string): Promise<{ cv: CvDoc; name: string } | null> {
  const { name, prof, facts } = await inputs(userId);
  if (!facts.length) return null;
  return { name, cv: buildCvDoc({ name, facts, field: chooseCvField(prof?.fields ?? [], []) }, { sectionOrder: prof?.cvSectionOrder }) };
}

export type Answer = { skill: string; evidence: string | null };
export type JobCvResult = {
  cv: CvDoc;
  /** Genel CV (uyarlanmamış kopya): önizlemede "Eski CV'yi göster". */
  general: CvDoc;
  /** Genel CV ve ilana özel CV'nin puanı (yüzde). */
  before: number;
  after: number;
  breakdown: { points: number; text: string }[];
  marks: CvMarks;
  /** Metinler yeniden yazılmadıysa (yalnız sıralama) nedeni; yoksa null. */
  note: string | null;
};

const withTech = (data: unknown, skill: string) => {
  const d = rec(data);
  const tech = strs(d.tech);
  return { ...d, tech: [...tech, skill] };
};

/** Yeni beceriyi `evidence` kaydının teknoloji listesine, yoksa yeni bir beceri kaydına yazıp CV'yi kurar. */
export async function buildJobCv(userId: string, jobId: string, answers: Answer[], wantAi: boolean): Promise<{ error: string } | { result: JobCvResult }> {
  const ctx = await loadReportCtx(userId, jobId);
  if (!ctx) return { error: "İlan ya da profil bulunamadı." };
  const { p, target, set, job: row } = ctx;
  const { name, prof, facts } = await inputs(userId);
  if (!facts.length) return { error: "Önce profilindeki Gerçekler bölümüne en az bir kayıt ekle; CV yalnızca onlardan hazırlanır." };
  const report = scoreJob(p, target);
  if (!report) return { error: "Bu ilan puanlanamadığı için ilana özel CV hazırlanamıyor." };

  // Yalnız raporda eksik görünen ve kullanıcının açıkça "Var" dediği beceriler; kanıt yalnız kendi deneyim/proje kaydı olabilir.
  const missing = new Set([...report.missing.required, ...report.missing.preferred]);
  const confirmed = answers.slice(0, 30).filter((a, i, all) => missing.has(a.skill) && all.findIndex((b) => b.skill === a.skill) === i);
  const evidenceOf = (a: Answer) => facts.find((f) => f.id === a.evidence && (f.kind === "experience" || f.kind === "project"));
  const plain = confirmed.filter((a) => !evidenceOf(a)).map((a) => a.skill);
  if (plain.length && facts.length >= MAX_FACTS) return { error: `En fazla ${MAX_FACTS} kayıt eklenebilir; önce Gerçekler'den bazılarını sil.` };
  const newSkillFact: IdFact | null = plain.length ? { id: randomUUID(), kind: "skill", data: { category: "", items: plain } } : null;
  const patched = new Map<string, unknown>();
  for (const a of confirmed) {
    const f = evidenceOf(a);
    if (f) patched.set(f.id, withTech(patched.get(f.id) ?? f.data, a.skill));
  }
  const facts2: IdFact[] = [...facts.map((f) => (patched.has(f.id) ? { ...f, data: patched.get(f.id) } : f)), ...(newSkillFact ? [newSkillFact] : [])];

  const field = chooseCvField(prof?.fields ?? [], row.fields);
  const sectionOrder = prof?.cvSectionOrder;
  const mk = (fs: IdFact[], itemOrder?: string[]) => buildCvDoc({ name, facts: fs as FactRow[], field }, { sectionOrder, itemOrder });
  const js = { required: target.required, preferred: target.preferred };
  const general = mk(facts);
  const withSkills = mk(facts2);
  const ordered = mk(facts2, tailorOrder(facts2, js));

  // Uyarlama (cv-tailor): yapay zekâ yalnız açık, kullanıcı istedi ve günlük hak varsa çalışır (birkaç model çağrısı olsa da 1 işlem); aksi halde kural tabanlı sıralama. Her başarısızlıkta özgün metin kalır.
  const original = (facts2.find((f) => f.kind === "summary")?.data as { text?: string } | undefined)?.text?.trim() ?? "";
  const quota = wantAi && aiAvailable() ? takeAiQuota({ day: prof?.aiDay ?? null, count: prof?.aiCount ?? null }, new Date()) : null;
  const have = new Set(cvProfile(p, ordered).skills);
  const analysis = (await loadAnalysis(db, jobId))?.data ?? rulesAnalysis({ title: row.title, description: row.description, source: row.source });
  const input: TailorInput = {
    jobTitle: row.title,
    required: target.required,
    preferred: target.preferred,
    wants: analysis.requirements.map((r) => r.text),
    responsibilities: analysis.responsibilities.map((r) => r.text),
    keywords: [...target.required, ...target.preferred].filter((i) => have.has(i)).map(skillName),
    headline: general.headline,
    summary: original,
    facts: facts2.filter((f) => f.kind !== "contact" && f.kind !== "link"),
  };
  const run = await tailorCv(input, quota ? {} : { available: false, fixtures: false });
  const out = run.output ?? { facts: [] };
  let note: string | null = null;
  if (!wantAi) note = "Yapay zekâ ile uyarlama seçilmedi; metinler değişmedi, yalnızca ilgili kayıtlar öne alındı.";
  else if (!aiAvailable()) note = "Yapay zekâ şu an kapalı; metinler değişmedi, yalnızca ilgili kayıtlar öne alındı.";
  else if (!quota) note = "Bugünkü yapay zekâ hakkın doldu; metinler değişmedi, yalnızca ilgili kayıtlar öne alındı.";
  else if (run.source === "fallback") note = "Yapay zekâ yanıt vermedi ya da yazdıkları gerçeklerinle doğrulanamadı; metinler değişmedi, yalnızca ilgili kayıtlar öne alındı.";

  // Aşamalar: yalnız sıra -> + özet -> + yeniden yazılan maddeler ve başlık satırı.
  const orderOnly = applyTailor(facts2, out, false);
  const orderedDoc = mk(orderOnly, tailorOrder(orderOnly, js));
  const withSummary: CvDoc = out.summary ? { ...orderedDoc, summary: out.summary } : orderedDoc;
  const full = applyTailor(facts2, out, true);
  const tailored: CvDoc = { ...mk(full, tailorOrder(full, js)), ...(out.summary ? { summary: out.summary } : {}), ...(out.headline ? { headline: out.headline } : {}) };
  const rewritten = rewrittenBullets(facts2, out);

  const pct = (cv: CvDoc) => Math.round(scoreCvDoc(p, cv, target, set)?.total0to100 ?? 0);
  const stages = { before: pct(general), skills: pct(withSkills), order: pct(orderedDoc), summary: pct(withSummary), bullets: pct(tailored) };
  const up = movedUp(withSkills, tailored);
  const lines = breakdown(stages, { skills: confirmed.length, moved: movedText(up), summary: !!out.summary, bullets: !!rewritten.length || !!out.headline });

  // Kullanıcı bu ilanda bölümleri kendi sıralamışsa yeniden uyarlamada o sıra korunur ("Varsayılan sıraya dön" sıfırlar).
  const prev = await getJobCv(userId, jobId);
  if (prev?.customOrder) Object.assign(tailored, { order: normalizeSectionOrder(prev.order), customOrder: true });
  const shown: CvDoc = tailored;

  await db.transaction(async (tx) => {
    for (const [id, data] of patched) await tx.update(fact).set({ data: data as never, updatedAt: new Date() }).where(and(eq(fact.id, id), eq(fact.userId, userId)));
    if (newSkillFact) {
      const [{ n }] = await tx.select({ n: sql<number>`coalesce(max(${fact.sort}), -1) + 1` }).from(fact).where(eq(fact.userId, userId));
      await tx.insert(fact).values({ id: newSkillFact.id, userId, kind: "skill", data: newSkillFact.data as never, sort: n });
    }
    if (quota) await tx.update(profile).set({ aiDay: quota.day, aiCount: quota.count, aiConsent: true }).where(eq(profile.userId, userId));
    await tx
      .insert(jobCv)
      .values({ userId, jobId, content: tailored, savedAt: null })
      .onConflictDoUpdate({ target: [jobCv.userId, jobCv.jobId], set: { content: tailored, savedAt: null, updatedAt: new Date() } });
  });
  if (patched.size || newSkillFact) await markCvFactsChanged(userId);

  return {
    result: {
      cv: shown,
      general,
      before: stages.before,
      after: stages.bullets,
      breakdown: lines,
      marks: { add: confirmed.map((a) => a.skill), up: up.map((m) => m.key), summary: out.summary, text: [...rewritten, ...(out.headline ? [out.headline] : [])] },
      note,
    },
  };
}

/** İlana özel CV taslağı/kaydı; yoksa null. */
export async function getJobCv(userId: string, jobId: string): Promise<CvDoc | null> {
  const [r] = await db.select({ content: jobCv.content }).from(jobCv).where(and(eq(jobCv.userId, userId), eq(jobCv.jobId, jobId)));
  return (r?.content as CvDoc | undefined) ?? null;
}

/** İlana özel CV'nin bölüm sırasını yazar (yalnız job_cv; gerçekler ve genel CV sırası değişmez). `order` null = varsayılan (genel CV) sırasına dön. Kayıtlı belgeler eskidiği için "kaydedildi" işareti kalkar. */
export async function setJobCvOrder(userId: string, jobId: string, order: readonly string[] | null): Promise<{ error: string } | { cv: CvDoc }> {
  const content = await getJobCv(userId, jobId);
  if (!content) return { error: "Önce ilana özel CV'yi hazırla." };
  let next: CvDoc;
  if (order) next = { ...content, order: normalizeSectionOrder(order) as SectionKey[], customOrder: true };
  else {
    const [prof] = await db.select({ o: profile.cvSectionOrder }).from(profile).where(eq(profile.userId, userId));
    next = { ...content, order: normalizeSectionOrder(prof?.o) };
    delete next.customOrder;
  }
  await db.update(jobCv).set({ content: next, savedAt: null, updatedAt: new Date() }).where(and(eq(jobCv.userId, userId), eq(jobCv.jobId, jobId)));
  return { cv: next };
}

/** "Belgelerime kaydet": ilana özel CV'nin PDF + Word'ü bu ilanın belgelerine yazılır (mail dokunulmaz) ve başvuru belgeleri artık ondan üretilir. */
export async function saveJobCv(userId: string, jobId: string): Promise<{ error: string } | { ok: true }> {
  const [content, [row], { name, prof }] = await Promise.all([getJobCv(userId, jobId), db.select().from(job).where(eq(job.id, jobId)), inputs(userId)]);
  if (!content || !row) return { error: "Önce ilana özel CV'yi hazırla." };
  const base = cvBase(name, row);
  const rows = await cvDocumentRows(content, { userId, jobId, companyId: row.companyId, field: chooseCvField(prof?.fields ?? [], row.fields), base });
  await db.transaction(async (tx) => {
    await tx.delete(document).where(and(eq(document.userId, userId), eq(document.jobId, jobId), sql`${document.kind} in ('cv_pdf', 'cv_docx')`));
    await tx.insert(document).values(rows);
    await tx.update(jobCv).set({ savedAt: new Date() }).where(and(eq(jobCv.userId, userId), eq(jobCv.jobId, jobId)));
  });
  return { ok: true };
}
