import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dropNonTech, aiTechTitles } from "./ai-titles";
import { fetchApify, parseApify } from "./apify";
import { fetchJSearch, parseJSearch } from "./jsearch";
import type { RawJob } from "./normalize";
import { buildQueries } from "./queries";
import { dailyBudget, monthKey, pick } from "./quota";

const fx = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), "utf8"));
const raw = (title: string): RawJob => ({ source: "t", externalId: title, url: "https://x", title, companyName: null, location: null, country: null, remote: null, description: null, postedAt: null });

test("JSearch: ayrıştırma, yayıncıya göre kaynak adı, geçersiz satırlar atılır", () => {
  const j = parseJSearch(fx("jsearch"));
  assert.deepEqual(j.map((x) => [x.source, x.externalId]), [["linkedin:jsearch", "js-1"], ["jsearch:indeedturkey", "js-2"]]);
  assert.equal(j[0].location, "Istanbul, TR");
  assert.equal(j[0].description, "Go ve Postgres");
  assert.equal(j[0].postedAt?.toISOString(), "2026-12-01T10:00:00.000Z");
  assert.equal(j[1].postedAt?.toISOString(), "2025-12-01T10:00:00.000Z");
  assert.equal(j[1].remote, true);
  assert.equal(parseJSearch(null).length, 0);
});

test("JSearch: yeni şekil (data.jobs[]) ve alan takma adları; LinkedIn bağlantısı yayıncıdan bağımsız linkedin:jsearch", () => {
  const j = parseJSearch(fx("jsearch-v2"));
  assert.deepEqual(j.map((x) => [x.source, x.externalId, x.country]), [["linkedin:jsearch", "v2-1", "TR"], ["jsearch:indeed", "v2-2", null]]);
  assert.equal(j[1].url, "https://tr.indeed.com/viewjob?jk=9");
  assert.equal(j[1].companyName, "Beta");
  assert.equal(parseJSearch({ data: { jobs: "x" } }).length, 0);
  assert.equal(parseJSearch({ jobs: [{ job_id: "a", job_title: "T", job_apply_link: "https://x.com/a" }] }).length, 1);
  assert.equal(parseJSearch(fx("jsearch"))[0].source, "linkedin:jsearch"); // eski şekil: yayıncı LinkedIn
});

test("JSearch: /search-v2 önce, 404'te /search'e düşer ve yolu hatırlar; başlık ve kota sayımı", async () => {
  const urls: string[] = [];
  let hdr: HeadersInit | undefined;
  const old = (async (u: string, init?: RequestInit) => {
    urls.push(u);
    hdr = init?.headers;
    return u.includes("/search-v2?") ? new Response("nope", { status: 404 }) : Response.json(fx("jsearch"));
  }) as unknown as typeof fetch;
  const r = await fetchJSearch(["q0", "q1"], "KEY", Infinity, old);
  assert.deepEqual(urls.map((u) => new URL(u).pathname), ["/search-v2", "/search", "/search"]);
  assert.match(urls[0], /^https:\/\/jsearch\.p\.rapidapi\.com\/search-v2\?query=q0&page=1&num_pages=1&country=tr$/);
  assert.deepEqual(hdr, { "X-RapidAPI-Key": "KEY", "X-RapidAPI-Host": "jsearch.p.rapidapi.com" });
  assert.deepEqual([r.requests, r.used, r.done, r.jobs.length, r.error], [3, 2, 2, 4, undefined]);
  const v2 = (async () => Response.json(fx("jsearch-v2"))) as unknown as typeof fetch;
  assert.equal((await fetchJSearch(["a"], "K", Infinity, v2)).jobs.length, 2);
});

test("JSearch: iki yol da 404 ya da 429: durur, durum kodu + gövde özeti, anahtar sızmaz", async () => {
  const gone = (async () => new Response("not found KEY here", { status: 404 })) as unknown as typeof fetch;
  const g = await fetchJSearch(["a", "b"], "KEY", Infinity, gone);
  assert.equal(g.requests, 2);
  assert.match(g.error ?? "", /^jsearch 404 \(\/search\): not found \*\*\* here$/);
  let n = 0;
  const limited = (async () => (++n === 2 ? new Response("", { status: 429 }) : Response.json(fx("jsearch")))) as unknown as typeof fetch;
  const l = await fetchJSearch(["a", "b", "c"], "K", Infinity, limited);
  assert.deepEqual([l.requests, l.done, l.jobs.length], [2, 1, 2]);
  assert.match(l.error ?? "", /429/);
});

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
const route = (h: Record<string, () => Response>, calls: string[] = []) =>
  (async (u: string, init?: RequestInit) => {
    const k = `${init?.method ?? "GET"} ${new URL(u).pathname}`;
    calls.push(k);
    return h[k]?.() ?? new Response("yok", { status: 500 });
  }) as unknown as typeof fetch;

test("Apify: ayrıştırma (iki şema), ülke Türkiye ise TR", () => {
  const j = parseApify(fx("apify"));
  assert.deepEqual(j.map((x) => [x.source, x.externalId, x.url, x.country]), [["linkedin:apify", "3901", "https://www.linkedin.com/jobs/view/3901", "TR"], ["linkedin:apify", "3902", "https://www.linkedin.com/jobs/view/3902", null]]);
  assert.equal(j[0].postedAt?.toISOString(), "2026-12-02T00:00:00.000Z");
  assert.equal(j[1].postedAt, null);
  assert.equal(j[1].description, "Docker");
  assert.equal(parseApify({}).length, 0);
});

test("Apify: asenkron başlatır, yoklar, veri kümesini alır; 402'de durur; süre yetmezse koşu saklanır", async () => {
  const calls: string[] = [];
  let polls = 0;
  const ok = route({
    "POST /v2/acts/curious_coder~linkedin-jobs-scraper/runs": () => json({ data: { id: "R1", status: "RUNNING", defaultDatasetId: "D1" } }),
    "GET /v2/actor-runs/R1": () => json({ data: { id: "R1", status: ++polls < 2 ? "RUNNING" : "SUCCEEDED", defaultDatasetId: "D1" } }),
    "GET /v2/datasets/D1/items": () => json(fx("apify")),
  }, calls);
  const sleep = async () => {};
  const r = await fetchApify(["a"], "T", Date.now() + 200_000, ok, { sleep });
  assert.deepEqual(calls.map((c) => c.split(" ")[0]), ["POST", "GET", "GET", "GET"]);
  assert.deepEqual([r.requests, r.done, r.jobs.length, r.error], [1, 1, 2, undefined]);

  const paid = (async () => new Response("kredi bitti", { status: 402 })) as unknown as typeof fetch;
  const p = await fetchApify(["a", "b"], "T", Date.now() + 200_000, paid, { sleep });
  assert.equal(p.requests, 1);
  assert.match(p.error ?? "", /402.*kredi bitti/);
  assert.equal((await fetchApify(["a"], "T", Date.now() + 1000, paid, { sleep })).requests, 0); // süre yetmez

  // Süre yetmedi: koşu kimliği saklanır
  let saved: unknown = "yok";
  const slow = route({
    "POST /v2/acts/curious_coder~linkedin-jobs-scraper/runs": () => json({ data: { id: "R2", status: "RUNNING", defaultDatasetId: "D2" } }),
    "GET /v2/actor-runs/R2": () => json({ data: { id: "R2", status: "RUNNING", defaultDatasetId: "D2" } }),
  });
  const s = await fetchApify(["a", "b"], "T", Date.now() + 30_000, slow, { sleep: async () => {}, pollMs: 20_000, setPending: async (v) => void (saved = v) });
  assert.equal(s.requests, 1);
  assert.match(s.error ?? "", /sonraki taramada/);
  assert.deepEqual({ ...(saved as object), startedAt: "" }, { runId: "R2", datasetId: "D2", startedAt: "" });
});

test("Apify: bekleyen koşu bitmişse veri kümesi alınır (yeni koşu yok); sürüyorsa beklenir; başarısızsa bırakılır", async () => {
  const pending = { runId: "R9", datasetId: "D9", startedAt: new Date().toISOString() };
  let cleared = false;
  const setPending = async (v: unknown) => void (cleared = v === null);
  const calls: string[] = [];
  const done = route({ "GET /v2/actor-runs/R9": () => json({ data: { status: "SUCCEEDED", defaultDatasetId: "D9" } }), "GET /v2/datasets/D9/items": () => json(fx("apify")) }, calls);
  const r = await fetchApify([], "T", Date.now() + 200_000, done, { pending, setPending });
  assert.deepEqual([r.jobs.length, r.requests, cleared, calls.length], [2, 0, true, 2]);

  cleared = false;
  const running = route({ "GET /v2/actor-runs/R9": () => json({ data: { status: "RUNNING" } }) });
  const w = await fetchApify(["a"], "T", Date.now() + 200_000, running, { pending, setPending });
  assert.deepEqual([w.requests, cleared], [0, false]);
  assert.match(w.error ?? "", /sürüyor/);

  const failed = route({ "GET /v2/actor-runs/R9": () => json({ data: { status: "FAILED" } }), "POST /v2/acts/curious_coder~linkedin-jobs-scraper/runs": () => json({ data: { id: "R10", status: "SUCCEEDED", defaultDatasetId: "D10" } }), "GET /v2/datasets/D10/items": () => json(fx("apify")) });
  const f = await fetchApify(["a"], "T", Date.now() + 200_000, failed, { pending, setPending });
  assert.deepEqual([f.requests, f.jobs.length, cleared], [1, 2, true]);
});

test("sorgular: alan × konum, stajyer/yeni mezun varyantı, çok kullanılan önce; imleçle dönüşümlü seçim", () => {
  const q = buildQueries([
    { seniority: ["junior", "intern"], fields: ["backend", "all_engineering"], locations: ["TR-35", "DE-berlin"] },
    { seniority: ["junior"], fields: ["backend", "bilinmeyen"], locations: ["TR-35"] },
    { seniority: ["new_grad"], fields: ["qa"] },
  ]);
  assert.deepEqual([...q].sort(), [
    "QA test engineer Türkiye",
    "QA test engineer stajyer intern yeni mezun Türkiye",
    "backend developer stajyer intern yeni mezun İzmir",
    "backend developer İzmir",
    "engineer stajyer intern yeni mezun İzmir",
    "engineer İzmir",
    "yazılım test uzmanı Türkiye",
    "yazılım test uzmanı stajyer intern yeni mezun Türkiye",
    "backend geliştirici stajyer intern yeni mezun İzmir",
    "backend geliştirici İzmir",
    "yazılım mühendisi stajyer intern yeni mezun İzmir",
    "yazılım mühendisi İzmir",
  ].sort());
  assert.equal(q[0], "backend developer İzmir");
  assert.equal(q[1], "backend geliştirici İzmir");
  assert.equal(q.length, 12);
  assert.ok(!q.some((x) => /Berlin|junior/i.test(x)));
  assert.deepEqual(pick(q, 2, 0), q.slice(0, 2));
  assert.deepEqual(pick(q, 4, 10), [q[10], q[11], q[0], q[1]]);
  const seen = new Set([0, 2, 4, 6, 8, 10].flatMap((c) => pick(q, 2, c)));
  assert.equal(seen.size, 12); // hepsi bir kez kullanılmadan tekrar yok
  assert.equal(pick(q, 20, 3).length, 12);
  assert.deepEqual(pick([], 3, 0), []);
});

test("kota: aylık pay günlere eşit bölünür, dolunca 0; imleç ve ay anahtarı", () => {
  const d = (s: string) => new Date(`${s}T12:00:00Z`);
  assert.equal(dailyBudget(200, 0, d("2026-12-01")), 7); // ceil(200/31)
  assert.equal(dailyBudget(200, 190, d("2026-12-30")), 5); // ceil(10/2)
  assert.equal(dailyBudget(30, 0, d("2026-12-01")), 1);
  assert.equal(dailyBudget(30, 30, d("2026-12-05")), 0);
  assert.equal(dailyBudget(0, 0), 0);
  assert.equal(monthKey(d("2026-12-31")), "2026-12");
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

test("kaynak etiketi: linkedin:* -> LinkedIn, diğerleri ':' öncesi", async () => {
  const { sourceLabel } = await import("../lib/source-label");
  assert.deepEqual(["linkedin:jsearch", "linkedin:apify", "kariyer.net", "jsearch:indeed"].map(sourceLabel), ["LinkedIn", "LinkedIn", "kariyer.net", "jsearch"]);
});

test("küme: LinkedIn (JSearch/Apify) ilanı kariyer.net ilanıyla aynı kümeye düşer (ülke TR)", async () => {
  const { clusterId } = await import("../lib/job-cluster");
  const js = parseJSearch(fx("jsearch"))[0]; // Backend Developer / Acme / TR
  const kariyer = clusterId({ companyName: "Acme A.Ş.", title: "Backend Developer - İstanbul", country: "TR" });
  assert.equal(clusterId(js), kariyer);
  assert.notEqual(kariyer, null);
});
