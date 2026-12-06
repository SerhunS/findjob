"use server";
import { displayCompanyName } from "@/lib/company-name";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { normalizeCompanyName } from "@/collect/normalize";
import { db } from "@/db";
import { company, interest } from "@/db/schema";
import { getSession } from "@/lib/session";
import { isPublicUrl } from "@/lib/verify-parse";
import { verifyCompany } from "@/lib/verify";

// name/website: hata sonrası form sıfırlanınca yazılanlar kaybolmasın.
export type AddCompanyState = { error?: string; name?: string; website?: string };
const VERIFY_BUDGET_MS = 25_000;

/** Giriş yapmış herkes firma ekleyebilir. Var olan firma (normalized_name) açılır; yeni firma "manual" kaynaklı, kullanıcının Hedef firması olur ve hemen doğrulanır. */
export async function addCompanyAction(_prev: AddCompanyState, fd: FormData): Promise<AddCompanyState> {
  const s = await getSession();
  if (!s) return { error: "Oturum yok." };
  const name = String(fd.get("name") ?? "").trim().slice(0, 150);
  const raw = String(fd.get("website") ?? "").trim().slice(0, 300);
  const normalized = normalizeCompanyName(name);
  const keep = { name, website: raw };
  if (!name || !normalized) return { error: "Firma adı gerekli.", ...keep };
  let url: URL | null = null;
  try {
    url = new URL(raw);
  } catch {}
  if (!url || !/^https?:$/.test(url.protocol) || !isPublicUrl(url.href)) return { error: "Web sitesi http:// veya https:// ile başlayan geçerli bir adres olmalı.", ...keep };

  const id = randomUUID();
  const [created] = await db
    .insert(company)
    .values({ id, name, displayName: displayCompanyName(name), normalizedName: normalized, domain: url.hostname.replace(/^www\./, ""), website: url.origin, source: "manual" })
    .onConflictDoNothing({ target: company.normalizedName })
    .returning({ id: company.id });
  let target = created?.id;
  if (!target) {
    // Zaten var: yeni kayıt açılmaz, yıldız/doğrulama yapılmaz; mevcut firmaya gidilir.
    [{ id: target }] = await db.select({ id: company.id }).from(company).where(eq(company.normalizedName, normalized));
    redirect(`/firmalar/${encodeURIComponent(target)}`);
  }
  await db.insert(interest).values({ userId: s.user.id, targetType: "company", targetId: target }).onConflictDoNothing();
  let failed = false;
  try {
    // shortcut: süre aşımında doğrulama sunucuda arka planda sürebilir; yalnız bekleme kesilir.
    const r = await Promise.race([verifyCompany(target, { force: true }), new Promise<null>((res) => setTimeout(() => res(null), VERIFY_BUDGET_MS))]);
    failed = r === null;
  } catch {
    failed = true;
  }
  for (const p of ["/firmalar", "/ilgilendiklerim"]) revalidatePath(p);
  redirect(`/firmalar/${encodeURIComponent(target)}${failed ? "?dogrulama=hata" : ""}`);
}
