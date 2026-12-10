import assert from "node:assert/strict";
import { test } from "node:test";
import { and } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { FIELD_IDS } from "./taxonomy";
import { clusterRep, placeCondition, jobConditions, jobHref, jobOrder, likePattern, parseJobParams } from "./job-query";

const profile = { seniority: ["intern"], profession: "computer_software", fields: ["all_engineering"], remoteOk: false, locations: [] as string[] };
const now = new Date("2026-12-05T12:00:00Z");
const render = (f: ReturnType<typeof parseJobParams>) => new PgDialect().sqlToQuery(and(...jobConditions(f, now))!);

test("profil varsayılanları yalnızca yeni/tümü sekmesinde ve form gönderilmediyse uygulanır", () => {
  assert.deepEqual(parseJobParams({}, profile).fields, ["all_engineering"]);
  assert.equal(parseJobParams({}, profile).remote, "0");
  assert.deepEqual(parseJobParams({ sekme: "gizlenen" }, profile).seniority, []);
  const sent = parseJobParams({ f: "1", seviye: "junior" }, profile);
  assert.deepEqual(sent.seniority, ["junior"]);
  assert.deepEqual(sent.fields, []);
  assert.equal(parseJobParams({}, null).seniority.length, 0);
});

test("geçersiz değerler elenir, sayfa ve gün sınırlanır", () => {
  const f = parseJobParams({ f: "1", seviye: ["senior", "bogus"], alan: "nope", gun: "99", sayfa: "-3", sekme: "x", uzaktan: "1" }, null);
  assert.deepEqual(f.seniority, ["senior"]);
  assert.deepEqual(f.fields, []);
  assert.equal(f.days, null);
  assert.equal(f.page, 1);
  assert.equal(f.tab, "yeni");
  assert.equal(f.remote, "1");
});

test("jobHref süzgeci f=1 ile korur ve gidiş-dönüş tutarlıdır", () => {
  const f = parseJobParams({ f: "1", q: "Mühendis", seviye: ["intern", "junior"], gun: "7", sekme: "tumu" }, null);
  const url = new URL(jobHref(f, { page: 2 }), "http://x");
  assert.equal(url.searchParams.get("sayfa"), "2");
  const back = parseJobParams(Object.fromEntries([...new Set(url.searchParams.keys())].map((k) => [k, url.searchParams.getAll(k)])), null);
  assert.deepEqual({ ...back, page: 1 }, f);
});

test("SQL: seviye süzgeci bilinmeyeni yalnız belirsiz=1 ile içerir, parametreler bağlıdır", () => {
  const q = render(parseJobParams({ f: "1", seviye: "senior", sekme: "tumu" }, null));
  assert.ok(!q.params.includes("unknown") && q.params.includes("senior"));
  const q2 = render(parseJobParams({ f: "1", seviye: "senior", sekme: "tumu", belirsiz: "1" }, null));
  assert.ok(q2.params.includes("unknown") && q2.params.includes("senior"));
});

test("K11: belirsiz seviye yeni/tümü sekmelerinde varsayılan gizli; belirsiz=1 ve başvurulan/gizlenen sekmelerinde değil; URL gidiş-dönüşü", () => {
  for (const sekme of ["yeni", "tumu"]) {
    assert.ok(render(parseJobParams({ f: "1", sekme }, null)).params.includes("unknown"), `${sekme}: unknown koşulu bağlı olmalı`);
    assert.ok(!render(parseJobParams({ f: "1", sekme, belirsiz: "1" }, null)).params.includes("unknown"));
  }
  for (const sekme of ["basvurulan", "gizlenen"]) assert.ok(!render(parseJobParams({ f: "1", sekme }, null)).params.includes("unknown"));
  assert.ok(!render(parseJobParams({ f: "1", sekme: "tumu", seviye: "unknown" }, null)).sql.includes('<> $'));
  const f = parseJobParams({ f: "1", sekme: "tumu", belirsiz: "1" }, null);
  assert.equal(f.unknown, true);
  assert.equal(new URL(jobHref(f), "http://x").searchParams.get("belirsiz"), "1");
  assert.equal(new URL(jobHref(f, { unknown: false }), "http://x").searchParams.has("belirsiz"), false);
});

test("SQL: all_engineering = 12 yazılım/BT alanının hepsi; alanı boş (gıda/makine mühendisi) ilan gelmez; seviye süzgeci ayrıca uygulanır", () => {
  const q = render(parseJobParams({ f: "1", alan: "all_engineering", seviye: "senior", sekme: "tumu" }, null));
  assert.ok(q.sql.includes("&&"));
  for (const id of FIELD_IDS) assert.ok(q.params.includes(id), id);
  assert.ok(!q.params.includes("all_engineering"));
  assert.ok(q.params.includes("senior") && !q.params.includes("intern"));
  const q2 = render(parseJobParams({ f: "1", alan: ["backend", "all_engineering"], sekme: "tumu" }, null));
  assert.ok(q2.sql.includes("&&") && q2.params.includes("qa"));
  const q3 = render(parseJobParams({ f: "1", alan: "backend", sekme: "tumu" }, null));
  assert.ok(q3.params.includes("backend") && !q3.params.includes("qa"));
});

test("arama metni kullanıcı girdisini parametre olarak bağlar ve LIKE karakterlerini kaçırır", () => {
  assert.equal(likePattern("100%_a"), "%100\\%\\_a%");
  const q = render(parseJobParams({ f: "1", q: "x'; drop table job;--", sekme: "tumu" }, null));
  assert.ok(!q.sql.includes("drop table"));
  assert.ok(q.params.includes("%x'; drop table job;--%"));
});

test("sekmeler: yeni oy/başvuru olmayanları, gizlenen yalnızca not_for_me'yi seçer", () => {
  assert.ok(render(parseJobParams({ f: "1" }, null)).sql.includes('"vote"."id" is null'));
  assert.ok(render(parseJobParams({ f: "1", sekme: "gizlenen" }, null)).params.includes("not_for_me"));
  assert.ok(!render(parseJobParams({ f: "1", sekme: "basvurulan" }, null)).sql.includes("closed_at"));
});

test("kaldırılan 'paket' sekmesi Yeni'ye düşer; sıralama sekmeye göre", () => {
  assert.equal(parseJobParams({ sekme: "paket" }, null).tab, "yeni");
  assert.equal(jobOrder("basvurulan").length, 1);
  assert.equal(jobOrder("gizlenen").length, 1);
  assert.equal(jobOrder("tumu").length, 2);
});

test("sıralama: varsayılan puan, sirala=yeni tarih; jobHref yalnız yeni'yi yazar", () => {
  assert.equal(parseJobParams({}, null).sort, "puan");
  assert.equal(parseJobParams({ sirala: "yeni" }, null).sort, "yeni");
  assert.equal(parseJobParams({ sirala: "bogus" }, null).sort, "puan");
  assert.ok(!jobHref(parseJobParams({}, null)).includes("sirala"));
  const f = parseJobParams({ f: "1", sirala: "yeni" }, null);
  assert.equal(new URL(jobHref(f), "http://x").searchParams.get("sirala"), "yeni");
});

const izmirUser = { seniority: [], fields: [], remoteOk: true, locations: ["İzmir, Turkey", "Dünya geneli"] };

test("konum: profil konumları varsayılan süzgeçtir (kodla); Türkiye geneli ve uzaktan yalnızca tercihlere göre eklenir", () => {
  const f = parseJobParams({}, izmirUser);
  assert.deepEqual(f.places, ["TR-35"]);
  assert.equal(f.allTurkey, true);
  assert.equal(f.remoteToo, true);
  const off = parseJobParams({}, { ...izmirUser, remoteOk: false });
  assert.equal(off.remoteToo, false);
  assert.deepEqual(parseJobParams({}, { ...izmirUser, locations: [] }).places, []);
  assert.equal(parseJobParams({}, { ...izmirUser, locations: [] }).remoteToo, false); // konum yoksa süzgeç yok
  const berlin = parseJobParams({}, { ...izmirUser, locations: ["Berlin, Germany"] });
  assert.deepEqual([berlin.places, berlin.allTurkey], [["DE-berlin"], false]);
  assert.equal(berlin.hideNoTr, false); // Türkiye dışındaki kullanıcıya uygunluk gizlemesi uygulanmaz
  assert.equal(f.hideNoTr, true);
  assert.equal(parseJobParams({ sekme: "basvurulan" }, izmirUser).hideNoTr, false);
});

test("konum: URL kodları doğrulanır; form gönderilince profil varsayılanı geçmez", () => {
  const f = parseJobParams({ f: "1", yer: ["TR-35", "bogus", "TR-35", "DE"] }, izmirUser);
  assert.deepEqual(f.places, ["TR-35", "DE"]);
  assert.equal(f.allTurkey, false);
  assert.equal(f.remoteToo, false);
  assert.equal(f.hideNoTr, false);
  const g = parseJobParams({ f: "1", tg: "1", uz: "1", tr: "1" }, null);
  assert.deepEqual([g.allTurkey, g.remoteToo, g.hideNoTr], [true, true, true]);
});

test("jobHref konum kodlarını ve düğmeleri gidiş-dönüşte korur", () => {
  const f = parseJobParams({ f: "1", yer: ["TR-35", "DE"], tg: "1", uz: "1", tr: "1", sekme: "tumu" }, null);
  const url = new URL(jobHref(f), "http://x");
  assert.deepEqual(url.searchParams.getAll("yer"), ["TR-35", "DE"]);
  const back = parseJobParams(Object.fromEntries([...new Set(url.searchParams.keys())].map((k) => [k, url.searchParams.getAll(k)])), null);
  assert.deepEqual(back, f);
});

test("SQL: il kodu places'e, ülke kodu country_codes'a bağlanır; Türkiye geneli / uzaktan yalnız seçilince eklenir", () => {
  const q = render(parseJobParams({ f: "1", yer: "TR-35", sekme: "tumu" }, null));
  assert.ok(q.sql.includes('"places" && array[') && !q.sql.includes("all_turkey") && !q.sql.includes("work_mode"));
  assert.ok(q.params.includes("TR-35"));
  const c = render(parseJobParams({ f: "1", yer: "DE", tg: "1", uz: "1", sekme: "tumu" }, null));
  assert.ok(c.sql.includes('"country_codes" && array[') && c.sql.includes("all_turkey") && c.sql.includes("work_mode"));
  assert.ok(!render(parseJobParams({ f: "1", sekme: "tumu" }, null)).sql.includes("places"));
});

test("SQL: uygunluk gizleme yalnız uzaktan + tr_eligible=no olanları eler (boş değerler kalır)", () => {
  const q = render(parseJobParams({ f: "1", tr: "1", sekme: "tumu" }, null));
  assert.ok(q.sql.includes("is distinct from"));
  assert.ok(!render(parseJobParams({ f: "1", sekme: "tumu" }, null)).sql.includes("is distinct from"));
});

test("uzaktan da gelsin: ülkeye bağlı tr_eligible=unknown uzaktan ilanlar gelmez", () => {
  const q = new PgDialect().sqlToQuery(placeCondition(["TR-35"], false, true)!);
  assert.match(q.sql, /not \(coalesce\("job"\."tr_eligible", 'unknown'\) = 'unknown' and coalesce\(cardinality\("job"\."country_codes"\), 0\) > 0\)/);
  assert.ok(q.params.includes("remote"));
  assert.doesNotMatch(new PgDialect().sqlToQuery(placeCondition(["TR-35"], false, false)!).sql, /tr_eligible/);
});

test("meslek: yeni/tümü sekmelerinde alan seçilmese de mesleğin alanlarıyla kesişim ve analiz süzgeci (isSoftware=false elenir) uygulanır; profili olmayana uygulanmaz", () => {
  const withProfile = (sekme: string, extra: Record<string, string> = {}) => render(parseJobParams({ f: "1", sekme, ...extra }, { ...profile, fields: [] }));
  for (const sekme of ["yeni", "tumu"]) {
    const q = withProfile(sekme);
    assert.ok(q.sql.includes("&&"), sekme);
    for (const id of FIELD_IDS) assert.ok(q.params.includes(id), `${sekme} ${id}`);
    assert.ok(q.sql.includes("job_analysis") && q.sql.includes("isSoftware"), sekme);
    const none = render(parseJobParams({ f: "1", sekme }, null)); // profil yok: tüm ilanlar
    assert.ok(!none.sql.includes("job_analysis") && !none.sql.includes("&&"), sekme);
  }
  // Başvurulan/gizlenen: kullanıcının kendi kaydı, meslek süzgeci yok
  for (const sekme of ["basvurulan", "gizlenen"]) {
    const q = withProfile(sekme);
    assert.ok(!q.sql.includes("job_analysis") && !q.sql.includes("&&"), sekme);
  }
  // Somut alan seçimi: yalnız o alan (meslek alanları parametre olarak eklenmez) ama analiz süzgeci yine var
  const q = withProfile("tumu", { alan: "backend" });
  assert.ok(q.sql.includes("job_analysis") && !q.params.includes("qa"));
  // Profil varsayılanı: all_engineering profilin mesleğine açılır
  const d = render(parseJobParams({ sekme: "tumu" }, profile));
  assert.ok(FIELD_IDS.every((id) => d.params.includes(id)) && !d.params.includes("all_engineering"));
  assert.equal(parseJobParams({}, profile).profession, "computer_software");
  assert.equal(parseJobParams({}, { ...profile, profession: undefined }).profession, "computer_software");
  assert.equal(parseJobParams({}, null).profession, null);
});

test("küme temsilcisi: önce firmanın ATS kaydı, sonra en yeni kopya", () => {
  const q = new PgDialect().sqlToQuery(clusterRep());
  assert.match(q.sql, /order by \(split_part\(j2\.source, ':', 1\) in \(\$1, \$2/);
  assert.ok(q.params.includes("greenhouse") && q.params.includes("workable") && q.params.includes("personio"));
  assert.match(q.sql, /\) desc, coalesce\(j2\.posted_at, j2\.first_seen_at\) desc/);
});
