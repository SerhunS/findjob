"use server";
import { and, count, eq, inArray, sql as dsql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { document, fact, profile, user } from "@/db/schema";
import { USER_LOCK_KEY } from "@/lib/constants";
import { takeAiQuota } from "@/lib/ai-quota";
import { aiAvailable, extractWithAi } from "@/lib/cv-ai";
import { normalizeSectionOrder } from "@/lib/cv-order";
import { extractCvRules, factKey, MAX_TEXT, type Draft } from "@/lib/cv-extract";
import { fileToText, MAX_FILE_BYTES, pdfReadPoorly, sniff } from "@/lib/cv-file";
import { FACT_SPECS, SINGLE_KINDS, isFactKind, parseFact, type FactKind } from "@/lib/facts";
import { getProfile, isOnboarded, markCvFactsChanged } from "@/lib/profile";
import { cleanTags } from "@/lib/profile-select";
import { requireSession } from "@/lib/session";
import { ONBOARDING_DONE } from "@/lib/steps";
import { DEFAULT_PROFESSION, validateSearchProfile } from "@/lib/taxonomy";

export type ActionState = { error?: string; ok?: boolean } | null;
const MAX_FACTS = 100;

/** Hedef: KVKK onayı + seviye + meslek + alan. Satır ancak ikisiyle oluşur (DB denetimleri gevşetilmez). */
export async function saveTarget(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { user: u } = await requireSession();
  const seniority = fd.getAll("seniority").map(String);
  const fields = fd.getAll("fields").map(String);
  const profession = String(fd.get("profession") ?? DEFAULT_PROFESSION);
  const errors = validateSearchProfile({ seniority, fields, profession });
  if (errors.length) return { error: errors[0] };

  const existing = await getProfile(u.id);
  if (!existing && fd.get("kvkk") !== "on") return { error: "Devam etmek için KVKK aydınlatma metnini onaylayın." };

  const now = new Date();
  await db
    .insert(profile)
    .values({ userId: u.id, seniority, profession, fields, kvkkAcceptedAt: now, onboardingStep: 1 })
    .onConflictDoUpdate({ target: profile.userId, set: { seniority, profession, fields, updatedAt: now } });
  // shortcut: alanı çıkarılan rolün CV'si silinmez; CV ekranı (F1-5) yetim rolleri gösterecek.
  if (!isOnboarded(existing)) redirect("/baslangic/tercihler");
  revalidatePath("/profil/arama");
  return { ok: true };
}

export async function savePrefs(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { user: u } = await requireSession();
  const existing = await getProfile(u.id);
  if (!existing) redirect("/baslangic/hedef");
  const locations = cleanTags(fd.getAll("locations").map(String));
  const languages = cleanTags(fd.getAll("languages").map(String));
  const remoteOk = fd.get("remoteOk") === "on";
  await db
    .update(profile)
    .set({ locations, languages, remoteOk, onboardingStep: Math.max(existing.onboardingStep, 2), updatedAt: new Date() })
    .where(eq(profile.userId, u.id));
  if (!isOnboarded(existing)) redirect("/baslangic/gercekler");
  revalidatePath("/profil/arama");
  return { ok: true };
}

export async function finishOnboarding() {
  const { user: u } = await requireSession();
  const existing = await getProfile(u.id);
  if (!existing || existing.onboardingStep < 2) redirect("/baslangic");
  await db.update(profile).set({ onboardingStep: ONBOARDING_DONE, updatedAt: new Date() }).where(eq(profile.userId, u.id));
  redirect("/ilanlar");
}

export async function saveFact(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { user: u } = await requireSession();
  const kind = String(fd.get("kind") ?? "");
  if (!isFactKind(kind)) return { error: "Geçersiz tür." };
  const raw: Record<string, string> = {};
  for (const s of FACT_SPECS[kind]) raw[s.key] = String(fd.get(s.key) ?? "");
  const parsed = parseFact(kind, raw);
  if ("error" in parsed) return { error: parsed.error };

  let id = String(fd.get("id") ?? "");
  // Özet ve iletişim tektir: varsa yenisi eklenmez, mevcut güncellenir.
  if (!id && SINGLE_KINDS.includes(kind)) id = (await db.select({ id: fact.id }).from(fact).where(and(eq(fact.userId, u.id), eq(fact.kind, kind))).limit(1))[0]?.id ?? "";
  if (id) {
    // Yalnız kendi satırı ve aynı tür güncellenir.
    const r = await db.update(fact).set({ data: parsed.data, updatedAt: new Date() }).where(and(eq(fact.id, id), eq(fact.userId, u.id), eq(fact.kind, kind))).returning({ id: fact.id });
    if (!r.length) return { error: "Kayıt bulunamadı." };
  } else {
    const [{ n }] = await db.select({ n: count() }).from(fact).where(eq(fact.userId, u.id));
    if (n >= MAX_FACTS) return { error: `En fazla ${MAX_FACTS} kayıt eklenebilir.` };
    await db.insert(fact).values({ id: randomUUID(), userId: u.id, kind, data: parsed.data, sort: await nextSort(u.id) });
  }
  await markCvFactsChanged(u.id);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Yeni kayıt, mevcut sıranın sonuna girer (sort = en büyük + 1). */
const nextSort = async (userId: string) => (await db.select({ n: dsql<number>`coalesce(max(${fact.sort}), -1) + 1` }).from(fact).where(eq(fact.userId, userId)))[0].n;

/** Genel CV sırası: bölüm sırası + tüm kayıtların sırası (kimlik listesi). İstemciye güvenilmez: yalnız kendi kayıtları, eksik/yinelenen atılır. */
export async function saveCvOrder(sections: string[], items: string[]): Promise<ActionState> {
  const { user: u } = await requireSession();
  const rows = await db.select({ id: fact.id }).from(fact).where(and(eq(fact.userId, u.id), inArray(fact.id, items.slice(0, MAX_FACTS))));
  const mine = new Set(rows.map((r) => r.id));
  const ids = items.filter((id, i) => mine.has(id) && items.indexOf(id) === i);
  await db.transaction(async (tx) => {
    await tx.update(profile).set({ cvSectionOrder: normalizeSectionOrder(sections), updatedAt: new Date() }).where(eq(profile.userId, u.id));
    for (const [i, id] of ids.entries()) await tx.update(fact).set({ sort: i }).where(and(eq(fact.id, id), eq(fact.userId, u.id)));
  });
  await markCvFactsChanged(u.id);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteFact(fd: FormData) {
  const { user: u } = await requireSession();
  await db.delete(fact).where(and(eq(fact.id, String(fd.get("id") ?? "")), eq(fact.userId, u.id)));
  await markCvFactsChanged(u.id);
  revalidatePath("/", "layout");
}

export type ExtractResult = { error: string } | { drafts: Draft[]; source: "rules" | "ai"; aiFailed: boolean; aiLimited: boolean; skipped: number; poorPdf?: boolean };

/** Özgeçmişten (PDF/docx/metin) gerçek TASLAKLARI ayıklar. Yüklenen dosya Belgeler'e kaydedilir; gerçekler önizlemeden önce kaydedilmez. */
export async function extractCv(fd: FormData): Promise<ExtractResult> {
  const { user: u } = await requireSession();
  let text = String(fd.get("text") ?? "");
  let poorPdf = false;
  const file = fd.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE_BYTES) return { error: "Dosya en fazla 5 MB olabilir." };
    const buf = new Uint8Array(await file.arrayBuffer());
    const type = sniff(buf);
    if (!type) return { error: "Yalnızca PDF veya Word (.docx) dosyası yükleyebilirsin." };
    try {
      text = await fileToText(buf, type);
    } catch {
      return { error: "Dosya okunamadı. Metni kopyalayıp yapıştırmayı dene." };
    }
    poorPdf = type === "pdf" && pdfReadPoorly(text);
    if (!text.trim() || (type === "pdf" && text.replace(/\s+/g, "").length < 40))
      return { error: "Bu PDF'in metni okunamıyor (taranmış ya da Canva'dan resim olarak çıkmış olabilir). Word (.docx) dosyası yükle ya da metni yapıştır." };
    // Yüklenen CV Profil > Belgeler'de saklanır. shortcut: aynı adlı önceki yükleme değiştirilir; kullanıcı başına üst sınır yok.
    const filename = (file.name || `cv.${type}`).replace(/[\r\n"\\]/g, "_").slice(0, 120);
    await db.transaction(async (tx) => {
      await tx.delete(document).where(and(eq(document.userId, u.id), eq(document.kind, "uploaded_cv"), eq(document.filename, filename)));
      await tx.insert(document).values({ id: randomUUID(), userId: u.id, kind: "uploaded_cv", filename, mime: type === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: Buffer.from(buf) });
    });
    revalidatePath("/profil/belgeler");
  }
  text = text.replace(/\r\n?/g, "\n").trim();
  if (!text) return { error: "Bir dosya seç ya da özgeçmiş metnini yapıştır." };
  if (text.length > MAX_TEXT) return { error: `Metin en fazla ${MAX_TEXT.toLocaleString("tr-TR")} karakter olabilir.` };

  // Yapay zekâ yalnızca sunucuda ayar varsa ve kullanıcı onay verdiyse; her hatada kurallara düşülür.
  let useAi = aiAvailable() && fd.has("ai");
  let aiLimited = false;
  if (aiAvailable()) {
    const set: Partial<typeof profile.$inferInsert> = { aiConsent: useAi };
    if (useAi) {
      // Günlük sınır: hak bittiyse sessizce kurallara düşülür. shortcut: oku-sonra-yaz, eşzamanlı istekler 1-2 fazladan hak alabilir.
      const p = await getProfile(u.id);
      const q = takeAiQuota({ day: p?.aiDay ?? null, count: p?.aiCount ?? null }, new Date());
      if (q) Object.assign(set, { aiDay: q.day, aiCount: q.count });
      else {
        useAi = false;
        aiLimited = true;
      }
    }
    await db.update(profile).set(set).where(eq(profile.userId, u.id));
  }
  const ai = useAi ? await extractWithAi(text) : null;
  const all = ai ?? extractCvRules(text);

  const existing = await db.select({ kind: fact.kind, data: fact.data }).from(fact).where(eq(fact.userId, u.id));
  const have = new Set(existing.map((f) => factKey(f.kind as FactKind, f.data)));
  const haveSingle = new Set(existing.map((f) => f.kind));
  // Tek kayıtlı türde (iletişim) mevcut bilgi ayıklanan taslakla ezilmez.
  const drafts = all.filter((d) => !have.has(factKey(d.kind, d.data)) && !(d.kind === "contact" && haveSingle.has("contact")));
  if (!drafts.length) return { error: all.length ? "Bulunan her şey zaten gerçeklerinde var." : "Bu metinden bir şey ayıklanamadı. Başlıkları (Deneyim, Eğitim, Yetenekler…) içeren tam metni yapıştırmayı dene." };
  return { drafts, source: ai ? "ai" : "rules", aiFailed: useAi && !ai, aiLimited, skipped: all.length - drafts.length, poorPdf };
}

export type AddResult = { error: string } | { added: number; skipped: number };

/** Önizlemede seçilen taslakları kaydeder. İstemciye güvenilmez: her öğe parseFact'ten geçer, kopyalar atlanır. */
export async function addDraftFacts(json: string): Promise<AddResult> {
  const { user: u } = await requireSession();
  let items: unknown;
  try {
    items = JSON.parse(json);
  } catch {
    return { error: "Geçersiz istek." };
  }
  if (!Array.isArray(items) || !items.length || items.length > MAX_FACTS) return { error: "Eklenecek bir şey seçilmedi." };
  const rows: { kind: FactKind; data: Record<string, string | string[]> }[] = [];
  for (const it of items) {
    const kind = it?.kind;
    if (!isFactKind(kind) || !it.values || typeof it.values !== "object") return { error: "Geçersiz istek." };
    const raw: Record<string, string> = {};
    for (const s of FACT_SPECS[kind]) raw[s.key] = typeof it.values[s.key] === "string" ? it.values[s.key] : "";
    const p = parseFact(kind, raw);
    if ("error" in p) return { error: p.error };
    rows.push({ kind, data: p.data });
  }
  const existing = await db.select({ kind: fact.kind, data: fact.data }).from(fact).where(eq(fact.userId, u.id));
  const seen = new Set(existing.map((f) => factKey(f.kind as FactKind, f.data)));
  const haveSingle = new Set(existing.map((f) => f.kind));
  const fresh = rows.filter((r) => {
    if (r.kind === "contact") {
      if (haveSingle.has("contact")) return false;
      haveSingle.add("contact");
    }
    const k = factKey(r.kind, r.data);
    return !seen.has(k) && seen.add(k);
  });
  if (existing.length + fresh.length > MAX_FACTS) return { error: `En fazla ${MAX_FACTS} kayıt eklenebilir.` };
  if (fresh.length) {
    const base = await nextSort(u.id);
    await db.insert(fact).values(fresh.map((r, i) => ({ id: randomUUID(), userId: u.id, kind: r.kind, data: r.data, sort: base + i })));
    await markCvFactsChanged(u.id);
    revalidatePath("/", "layout");
  }
  return { added: fresh.length, skipped: rows.length - fresh.length };
}

/** Hesabı siler: kullanıcı satırı silinince profil, gerçekler, CV, oturum cascade gider; oylar anonim kalır. */
export async function deleteAccount(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { user: u } = await requireSession();
  if (String(fd.get("email") ?? "").trim().toLowerCase() !== u.email.toLowerCase()) return { error: "E-posta adresi eşleşmiyor." };
  const result = await db.transaction(async (tx) => {
    await tx.execute(dsql`select pg_advisory_xact_lock(${USER_LOCK_KEY})`);
    const [me] = await tx.select({ role: user.role }).from(user).where(eq(user.id, u.id));
    if (!me) return "gone" as const;
    if (me.role === "admin") {
      const [{ n }] = await tx.select({ n: count() }).from(user).where(eq(user.role, "admin"));
      if (n <= 1) return "last-admin" as const;
    }
    try {
      await tx.delete(user).where(eq(user.id, u.id));
    } catch {
      return "blocked" as const; // davet üretmiş admin: invites.created_by restrict
    }
    return "ok" as const;
  });
  if (result === "last-admin") return { error: "Tek admin hesabı silinemez." };
  if (result === "blocked") return { error: "Bu hesapla üretilmiş davetler var; hesap şimdilik silinemiyor." };
  redirect("/");
}
