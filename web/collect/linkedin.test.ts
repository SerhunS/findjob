import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dropNonTech, aiTechTitles } from "./ai-titles";
import { fetchApify, parseApify } from "./apify";
import { fetchJSearch, parseJSearch } from "./jsearch";
import type { RawJob } from "./normalize";
import { buildQueries, rotate } from "./queries";

const fx = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), "utf8"));
const raw = (title: string): RawJob => ({ source: "t", externalId: title, url: "https://x", title, companyName: null, location: null, country: null, remote: null, description: null, postedAt: null });

test("JSearch: ayrıştırma, yayıncıya göre kaynak adı, geçersiz satırlar atılır", () => {
  const j = parseJSearch(fx("jsearch"));
  assert.deepEqual(j.map((x) => [x.source, x.externalId]), [["jsearch:linkedin", "js-1"], ["jsearch:indeedturkey", "js-2"]]);
  assert.equal(j[0].location, "Istanbul, TR");
  assert.equal(j[0].description, "Go ve Postgres");
  assert.equal(j[0].postedAt?.toISOString(), "2026-12-01T10:00:00.000Z");
  assert.equal(j[1].postedAt?.toISOString(), "2025-12-01T10:00:00.000Z");
  assert.equal(j[1].remote, true);
  assert.equal(parseJSearch(null).length, 0);
});

test("JSearch: istek bütçesi, başlıklar, 429'da durur ama gelenler korunur", async () => {
  const urls: string[] = [];
  let hdr: HeadersInit | undefined;
  const ok = (async (u: string, init?: RequestInit) => { urls.push(u); hdr = init?.headers; return Response.json(fx("jsearch")); }) as unknown as typeof fetch;
  const r = await fetchJSearch(Array.from({ length: 10 }, (_, i) => `q${i}`), "KEY", Infinity, ok);
  assert.equal(r.requests, 6);
  assert.match(urls[0], /^https:\/\/jsearch\.p\.rapidapi\.com\/search\?query=q0&page=1&num_pages=1&country=tr$/);
  assert.deepEqual(hdr, { "X-RapidAPI-Key": "KEY", "X-RapidAPI-Host": "jsearch.p.rapidapi.com" });
  let n = 0;
  const limited = (async () => (++n === 2 ? new Response("", { status: 429 }) : Response.json(fx("jsearch")))) as unknown as typeof fetch;
  const l = await fetchJSearch(["a", "b", "c"], "K", Infinity, limited);
  assert.equal(l.requests, 2);
  assert.equal(l.jobs.length, 2);
  assert.match(l.error ?? "", /429/);
});

test("Apify: ayrıştırma (iki şema), kimlik/bağlantı eksikse atılır, 402'de durur", async () => {
  const j = parseApify(fx("apify"));
  assert.deepEqual(j.map((x) => [x.source, x.externalId, x.url]), [["linkedin:apify", "3901", "https://www.linkedin.com/jobs/view/3901"], ["linkedin:apify", "3902", "https://www.linkedin.com/jobs/view/3902"]]);
  assert.equal(j[0].postedAt?.toISOString(), "2026-12-02T00:00:00.000Z");
  assert.equal(j[1].postedAt, null);
  assert.equal(j[1].description, "Docker");
  assert.equal(parseApify({}).length, 0);
  const paid = (async () => new Response("", { status: 402 })) as unknown as typeof fetch;
  const r = await fetchApify(["a", "b"], "T", Date.now() + 200_000, paid);
  assert.equal(r.requests, 1);
  assert.match(r.error ?? "", /402/);
  assert.equal((await fetchApify(["a"], "T", Date.now() + 1000, paid)).requests, 0); // süre yetmez
});

test("sorgular: (alan, seviye) çiftlerinden tekil ve sıralı; dilim geceden geceye döner", () => {
  const q = buildQueries([{ seniority: ["junior", "intern"], fields: ["backend", "all_engineering"] }, { seniority: ["junior"], fields: ["backend", "bilinmeyen"] }]);
  assert.deepEqual(q, ["backend developer intern Türkiye", "backend developer junior Türkiye", "engineer intern Türkiye", "engineer junior Türkiye"]);
  const day = (n: number) => new Date(n * 86_400_000);
  assert.deepEqual(rotate(q, 2, day(0)), q.slice(0, 2));
  assert.deepEqual(rotate(q, 2, day(1)), q.slice(2, 4));
  assert.deepEqual(rotate(q, 2, day(2)), q.slice(0, 2));
  assert.equal(rotate(q, 9, day(3)).length, 4);
  assert.deepEqual(rotate([], 3), []);
});

test("yapay zekâ: ≤40'lık gruplar, {id: tech|non_tech}, bozuk yanıt = elenir", async () => {
  const titles = Array.from({ length: 85 }, (_, i) => `T${i}`);
  const sizes: number[] = [];
  const chat = async (o: { user: string }) => {
    const m = JSON.parse(o.user) as Record<string, string>;
    sizes.push(Object.keys(m).length);
    return Object.fromEntries(Object.entries(m).map(([k, t]) => [k, t === "T41" || t === "T84" ? "tech" : "non_tech"]));
  };
  const r = await aiTechTitles(titles, chat as never);
  assert.deepEqual(sizes, [40, 40, 5]);
  assert.deepEqual(r.flatMap((v, i) => (v ? [i] : [])), [41, 84]);
  assert.deepEqual(await aiTechTitles(["a"], (async () => null) as never), [false]);
});

test("dropNonTech: belirsiz unvanı yapay zekâ onaylarsa kalır; kapalıysa ve kesin teknik olmayan elenir", async () => {
  const jobs = ["Backend Developer", "Sales Engineer, Data Platform", "Account Executive, Data Cloud"].map(raw);
  const asked: string[] = [];
  const chat = (async (o: { user: string }) => { asked.push(...Object.values(JSON.parse(o.user) as Record<string, string>)); return { 0: "tech" }; }) as never;
  assert.deepEqual((await dropNonTech(jobs, chat, true)).map((j) => j.title), ["Backend Developer", "Sales Engineer, Data Platform"]);
  assert.deepEqual(asked, ["Sales Engineer, Data Platform"]); // yalnız belirsiz olan sorulur
  assert.deepEqual((await dropNonTech(jobs, chat, false)).map((j) => j.title), ["Backend Developer"]);
});
