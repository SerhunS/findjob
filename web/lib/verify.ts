// Tek tıkla doğrulama: ilan hâlâ açık mı, firmanın sitesi, kariyer sayfası, e-postalar, başvuru yöntemi.
// Yalnızca sunucuda çalışır. Her doğrulamada en fazla MAX_REQUESTS istek, her istek 8 sn zaman aşımı.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { company, companyEvidence, job } from "@/db/schema";
import {
  atsBoardUrl,
  brandMatches,
  detectApplyMethod,
  extractEmails,
  findCareersLink,
  isClosedPage,
  isPublicUrl,
  websiteCandidates,
} from "./verify-parse";

export const VERIFY_TTL_MS = 24 * 3600_000;
const MAX_REQUESTS = 8;
const TIMEOUT_MS = 8000;
const UA = "findjob-verify/0.1 (+https://github.com/SerhunS/findjob)";
const MAX_BODY = 400_000;

type Page = { status: number; url: string; text: string };

/** Bütçeli getirici: bütçe bitince veya ağ hatasında null. */
function pager() {
  let used = 0;
  return async (url: string): Promise<Page | null> => {
    if (used >= MAX_REQUESTS || !isPublicUrl(url)) return null;
    used++;
    // shortcut: VERIFY_FIXTURES yalnızca e2e (playwright webServer env) içindir; üretimde tanımlı olmamalı. Eksik fixture = 404.
    if (process.env.VERIFY_FIXTURES === "1") {
      const u = new URL(url);
      const key = `${u.hostname}${u.pathname}`.replace(/[^a-z0-9.]+/gi, "_").replace(/_+$/, "");
      try {
        return { status: 200, url, text: readFileSync(join(process.cwd(), "lib", "fixtures", "verify", `${key}.fx`), "utf8") };
      } catch {
        return { status: 404, url, text: "" };
      }
    }
    try {
      // Yönlendirmeler elle izlenir; her adımda hedefin herkese açık bir adres olduğu denetlenir (iç ağa istek yok).
      // shortcut: DNS çözümlemesi denetlenmez (ad → iç IP); yalnız URL biçimi/ana makine adı denetlenir.
      let cur = url;
      for (let hop = 0; hop < 5; hop++) {
        const res = await fetch(cur, { headers: { "User-Agent": UA, Accept: "text/html,application/json;q=0.9,*/*;q=0.5" }, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "manual" });
        const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
        if (!loc) return { status: res.status, url: cur, text: (await res.text()).slice(0, MAX_BODY) };
        cur = new URL(loc, cur).toString();
        if (!isPublicUrl(cur)) return null;
      }
      return null;
    } catch {
      return null;
    }
  };
}
type Get = ReturnType<typeof pager>;

type Found = { kind: "website" | "careers" | "email"; value: string; sourceUrl: string };

async function saveEvidence(companyId: string, found: Found[]) {
  const now = new Date();
  for (const f of found)
    await db
      .insert(companyEvidence)
      .values({ id: randomUUID(), companyId, kind: f.kind, value: f.value, sourceUrl: f.sourceUrl, verifiedAt: now })
      .onConflictDoUpdate({ target: [companyEvidence.companyId, companyEvidence.kind, companyEvidence.value], set: { sourceUrl: f.sourceUrl, verifiedAt: now } });
}

/** Web sitesi + kariyer sayfası + e-postalar. `extraText` ilan açıklaması/sayfasından gelen ek metin. */
async function discoverCompany(get: Get, c: typeof company.$inferSelect, o: { source?: string; tr: boolean; description?: string | null; extraEmailText?: string; from?: string }): Promise<Found[]> {
  const found: Found[] = [];
  const email = (text: string, from: string) => {
    for (const e of extractEmails(text)) if (found.filter((f) => f.kind === "email").length < 5 && !found.some((f) => f.kind === "email" && f.value === e)) found.push({ kind: "email", value: e, sourceUrl: from });
  };
  const board = o.source ? atsBoardUrl(o.source) : null;
  if (board) found.push({ kind: "careers", value: board, sourceUrl: board });
  if (o.extraEmailText) email(o.extraEmailText, o.from ?? "");

  let home: Page | null = null;
  const cands = websiteCandidates(c, o.description, o.tr).slice(0, 3);
  for (const cand of cands) {
    const p = await get(cand);
    if (p && p.status >= 200 && p.status < 300 && brandMatches(p.text, c.name)) {
      home = { ...p, url: new URL(p.url).origin + "/" };
      break;
    }
  }
  if (home) {
    const origin = new URL(home.url).origin;
    found.push({ kind: "website", value: origin, sourceUrl: home.url });
    email(home.text, home.url);
    let careers = findCareersLink(home.text, home.url);
    if (careers) found.push({ kind: "careers", value: careers, sourceUrl: home.url });
    for (const path of ["/iletisim", "/contact"]) {
      const p = await get(origin + path);
      if (p && p.status === 200) {
        email(p.text, origin + path);
        break;
      }
    }
    if (!careers && !board)
      for (const path of ["/careers", "/kariyer", "/jobs"]) {
        const p = await get(origin + path);
        if (p && p.status === 200 && new URL(p.url).pathname.replace(/\/+$/, "") === path) {
          careers = origin + path;
          found.push({ kind: "careers", value: careers, sourceUrl: careers });
          break;
        }
      }
  }
  return found;
}

export type VerifyResult = { cached: boolean; open?: "open" | "closed" | "unknown"; found: number; at: Date };

export async function verifyCompany(companyId: string, opts: { force?: boolean } = {}): Promise<VerifyResult | null> {
  const [c] = await db.select().from(company).where(eq(company.id, companyId));
  if (!c) return null;
  if (!opts.force && c.verifiedAt && Date.now() - c.verifiedAt.getTime() < VERIFY_TTL_MS) return { cached: true, found: 0, at: c.verifiedAt };
  const found = await discoverCompany(pager(), c, { tr: /^(tr|türkiye|turkey)$/i.test(c.country ?? "") });
  await saveEvidence(c.id, found);
  await persistWebsite(c, found);
  const at = new Date();
  await db.update(company).set({ verifiedAt: at }).where(eq(company.id, c.id));
  return { cached: false, found: found.length, at };
}

async function persistWebsite(c: typeof company.$inferSelect, found: Found[]) {
  const site = found.find((f) => f.kind === "website");
  if (site && !c.website) await db.update(company).set({ website: site.value, updatedAt: new Date() }).where(eq(company.id, c.id));
}

/** İlanın hâlâ açık olup olmadığı. ATS'lerde herkese açık JSON, diğerlerinde sayfa; belirsizse "unknown" (hiçbir şey değişmez). */
async function checkOpen(get: Get, j: typeof job.$inferSelect): Promise<{ open: "open" | "closed" | "unknown"; page: Page | null }> {
  const [type, slug] = j.source.split(":");
  const s = encodeURIComponent(slug ?? ""), id = encodeURIComponent(j.externalId);
  if (type === "greenhouse" || type === "lever") {
    const p = await get(type === "greenhouse" ? `https://boards-api.greenhouse.io/v1/boards/${s}/jobs/${id}` : `https://api.lever.co/v0/postings/${s}/${id}`);
    return { open: !p ? "unknown" : p.status === 404 || p.status === 410 ? "closed" : p.status < 300 ? "open" : "unknown", page: null };
  }
  if (type === "ashby") {
    // shortcut: Ashby'de tek ilan ucu yok; pano listesi çekilir (1 istek).
    const p = await get(`https://api.ashbyhq.com/posting-api/job-board/${s}`);
    if (!p || p.status >= 300) return { open: "unknown", page: null };
    try {
      const jobs = (JSON.parse(p.text) as { jobs?: { id?: string; isListed?: boolean }[] }).jobs ?? [];
      return { open: jobs.some((x) => x.id === j.externalId && x.isListed !== false) ? "open" : "closed", page: null };
    } catch {
      return { open: "unknown", page: null };
    }
  }
  const p = await get(j.url);
  if (!p) return { open: "unknown", page: null };
  if (isClosedPage(p.status, p.text)) return { open: "closed", page: p };
  return { open: p.status >= 200 && p.status < 300 ? "open" : "unknown", page: p };
}

export async function verifyJob(jobId: string, opts: { force?: boolean } = {}): Promise<VerifyResult | null> {
  const [j] = await db.select().from(job).where(eq(job.id, jobId));
  if (!j) return null;
  if (!opts.force && j.verifiedAt && Date.now() - j.verifiedAt.getTime() < VERIFY_TTL_MS) return { cached: true, open: j.closedAt ? "closed" : "open", found: 0, at: j.verifiedAt };
  const get = pager();
  const { open, page } = await checkOpen(get, j);
  const at = new Date();
  const apply = detectApplyMethod({ url: j.url, source: j.source, description: j.description });
  let found: Found[] = [];
  if (j.companyId) {
    const [c] = await db.select().from(company).where(eq(company.id, j.companyId));
    if (c) {
      found = await discoverCompany(get, c, { source: j.source, tr: j.country === "TR", description: j.description, extraEmailText: [j.description, page?.text].filter(Boolean).join("\n"), from: j.url });
      await saveEvidence(c.id, found);
      await persistWebsite(c, found);
      await db.update(company).set({ verifiedAt: at }).where(and(eq(company.id, c.id)));
    }
  }
  await db
    .update(job)
    .set({ verifiedAt: at, applyMethod: apply.method, applyEmail: apply.email, ...(open === "closed" ? { closedAt: j.closedAt ?? at } : open === "open" ? { closedAt: null } : {}) })
    .where(eq(job.id, j.id));
  return { cached: false, open, found: found.length, at };
}
