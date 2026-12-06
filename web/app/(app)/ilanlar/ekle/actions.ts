"use server";
import { eq } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { normalizeCompanyName } from "@/collect/normalize";
import { db } from "@/db";
import { company, job } from "@/db/schema";
import { displayCompanyName } from "@/lib/company-name";
import { detectFields } from "@/lib/fields";
import { clusterId } from "@/lib/job-cluster";
import { jobGeo } from "@/lib/geo";
import { cleanUrl, draftFromText, fetchJobPage, isLinkedIn, type Draft } from "@/lib/job-add";
import { detectSeniority } from "@/lib/seniority";
import { getSession } from "@/lib/session";

export type PreviewState = { error?: string; draft?: Draft };
export type AddState = { error?: string };

const URL_RE = /https?:\/\/\S+/;
const MIN_TEXT = 40; // bundan kısa artık metin "yalnız bağlantı" sayılır

export async function previewJobAction(_prev: PreviewState, fd: FormData): Promise<PreviewState> {
  if (!(await getSession())) return { error: "Oturum yok." };
  const input = String(fd.get("girdi") ?? "").slice(0, 30_000);
  const raw = URL_RE.exec(input)?.[0] ?? "";
  const url = raw ? cleanUrl(raw) : null;
  if (raw && !url) return { error: "Bu bağlantı kabul edilmedi. Herkese açık bir https adresi gir ya da ilan metnini yapıştır." };
  const text = input.replace(raw, "").trim();
  if (text.length >= MIN_TEXT) {
    const d = await draftFromText(text, url ?? "");
    return d.title ? { draft: d } : { error: "İlan metninden unvan çıkarılamadı." };
  }
  if (!url) return { error: "Bir ilan bağlantısı ya da ilan metni gir." };
  const page = await fetchJobPage(url);
  if (!page?.title) return { error: "Sayfa okunamadı (LinkedIn çoğu zaman engeller). İlan metnini kopyalayıp buraya yapıştır." };
  return { draft: { ...page, url } };
}

const f = (fd: FormData, k: string, n: number) => String(fd.get(k) ?? "").trim().slice(0, n);

export async function addJobAction(_prev: AddState, fd: FormData): Promise<AddState> {
  if (!(await getSession())) return { error: "Oturum yok." };
  const title = f(fd, "title", 200);
  const companyName = f(fd, "company", 150) || null;
  const location = f(fd, "location", 150) || null;
  const description = f(fd, "description", 20000) || null;
  const rawUrl = f(fd, "url", 2000);
  const url = rawUrl ? cleanUrl(rawUrl) : null;
  if (!title) return { error: "Unvan gerekli." };
  if (rawUrl && !url) return { error: "Bağlantı geçersiz." };
  if (url && (await db.select({ id: job.id }).from(job).where(eq(job.url, url)).limit(1)).length) return { error: "Bu ilan zaten ekli." };

  const id = randomUUID();
  let companyId: string | null = null;
  const n = normalizeCompanyName(companyName);
  if (n) {
    await db.insert(company).values({ id: randomUUID(), name: companyName!, displayName: displayCompanyName(companyName), normalizedName: n, source: "manual" }).onConflictDoNothing({ target: company.normalizedName });
    [{ id: companyId }] = await db.select({ id: company.id }).from(company).where(eq(company.normalizedName, n));
  }
  // Bağlantısız (yalnız metin) ilanın url'si "manual:<id>"; arayüz http olmayanı bağlantı yapmaz.
  const finalUrl = url ?? `manual:${id}`;
  await db.insert(job).values({
    id,
    source: url && isLinkedIn(url) ? "manual:linkedin" : "manual",
    externalId: url ? createHash("sha1").update(url).digest("hex").slice(0, 24) : id,
    url: finalUrl,
    title,
    companyId,
    companyName,
    clusterId: clusterId({ companyName, title, location, country: null }),
    location,
    ...jobGeo({ location, source: "manual", title, description }),
    seniority: detectSeniority(title, description ?? ""),
    fields: detectFields(title, description ?? ""),
    description,
  });
  redirect(`/ilanlar/${id}`);
}
