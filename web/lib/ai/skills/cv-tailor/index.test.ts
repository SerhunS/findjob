import assert from "node:assert/strict";
import { test } from "node:test";
import { applyTailor, rewrittenBullets, sourceBullets, type IdFact } from "../../../cv-tailor";
import { findSkills } from "../../../skills";
import { runSkill } from "../../skill";
import { cvTailor, tailorCv, validateTailor, type TailorInput } from "./index";

const ids = (...n: string[]) => n.flatMap((x) => findSkills(x, { loose: true }));

const FACTS: IdFact[] = [
  { id: "e-old", kind: "experience", data: { company: "Eski AS", title: "Support", bullets: ["Helped customers with orders"], tech: [] } },
  { id: "e-int", kind: "experience", data: { company: "Acme Ltd", title: "Software Intern", bullets: ["Wrote unit tests for the billing module", "Built internal REST API services with Node.js used by 3 teams"], tech: ["Git", "Node.js", "Jest"] } },
  { id: "p1", kind: "project", data: { name: "Queue", description: "Message queue service", bullets: ["Handled 5000 messages per minute"], tech: ["Python", "Kafka"] } },
  { id: "k1", kind: "skill", data: { category: "Languages", items: ["Java", "Node.js", "SQL"] } },
  { id: "k2", kind: "skill", data: { category: "Other", items: ["Git", "Docker"] } },
  { id: "ed", kind: "education", data: { school: "MCBU", degree: "BSc Computer Engineering" } },
];

const input = (over: Partial<TailorInput> = {}): TailorInput => ({
  jobTitle: "Node.js Backend Developer",
  required: ids("Node.js"),
  preferred: ids("Docker"),
  wants: ["Node.js", "REST API"],
  responsibilities: [],
  keywords: ["Node.js", "Docker"],
  headline: "Software Engineer",
  summary: "Junior developer who builds backend services.",
  facts: FACTS,
  ...over,
});
const edit = (out: ReturnType<typeof validateTailor>, id: string) => out?.facts.find((e) => e.id === id);

const texts = (out: ReturnType<typeof validateTailor>, id: string) => edit(out, id)?.bullets?.map((b) => b.text);

test("fallback: bullet, teknoloji ve beceri öğeleri ilanla ilgili olan öne; metin ve özet değişmez; ilanda olup gerçekte olmayan beceri eklenmez", () => {
  const out = cvTailor.fallback(input())!;
  const intern = edit(out, "e-int");
  assert.deepEqual(intern?.bullets?.map((b) => b.from), [1, 0]); // Node.js'li madde öne
  assert.deepEqual(intern?.bullets?.map((b) => b.text), [sourceBullets(FACTS[1])[1], sourceBullets(FACTS[1])[0]]); // metin aynen
  assert.deepEqual(intern?.tech, ["Node.js", "Git", "Jest"]);
  assert.deepEqual(edit(out, "k1")?.items, ["Node.js", "Java", "SQL"]);
  assert.deepEqual(edit(out, "k2")?.items, ["Docker", "Git"]);
  assert.equal(edit(out, "e-old"), undefined); // değişmeyen kayıt çıktıda yok
  assert.equal(out.summary, undefined);
  assert.equal(out.headline, undefined);
  // Kubernetes/Express gibi gerçekte olmayan hiçbir şey yok.
  assert.ok(!JSON.stringify(out).includes("Kubernetes"));
  // hiç ilgili şey yoksa sıra aynen kalır
  assert.deepEqual(cvTailor.fallback(input({ required: [], preferred: [] }))?.facts, []);
});

test("validate: geçerli yeniden yazım kabul edilir; madde kendi kaydından, yeniden sıralanmış olarak gelir", () => {
  const out = validateTailor(
    {
      facts: [{ id: "e-int", bullets: [{ from: 1, text: "Built Node.js REST API backend services used by 3 teams" }, { from: 0, text: "Wrote Node.js unit tests for the billing module" }] }],
      summary: "Junior developer who builds backend services with Node.js and Docker.",
      headline: "Software Engineer | Node.js",
    },
    input(),
  );
  assert.deepEqual(texts(out, "e-int"), ["Built Node.js REST API backend services used by 3 teams", "Wrote Node.js unit tests for the billing module"]);
  assert.equal(out?.summary, "Junior developer who builds backend services with Node.js and Docker.");
  assert.equal(out?.headline, "Software Engineer | Node.js");
  // tech/skill öğeleri modelin atladığı kayıtlarda kural sırasını alır
  assert.deepEqual(edit(out, "k1")?.items, ["Node.js", "Java", "SQL"]);
});

test("validate: uydurma beceri, sayı, şirket ve başka kayıttan beceri, madde bazında özgün metne döner (diğer maddeler korunur)", () => {
  const src = sourceBullets(FACTS[1]);
  const bad = (text: string) => texts(validateTailor({ facts: [{ id: "e-int", bullets: [{ from: 0, text }, { from: 1, text: "Built Node.js REST API backend services used by 3 teams" }] }] }, input()), "e-int")!;
  for (const text of [
    "Wrote unit tests with Kubernetes for the billing module", // gerçekte olmayan beceri
    "Wrote unit tests for the billing module covering 90 cases", // gerçekte olmayan sayı
    "Wrote unit tests for the billing module at Google", // gerçekte olmayan şirket / özel ad
    "Wrote Kafka unit tests for the billing module", // Kafka başka kayıtta (Queue projesi), bu kayıtta yok
    "Led a completely different initiative about marketing campaigns", // içerik sözcüklerinin <%70'i kaynakta
    "x".repeat(400),
  ])
    assert.equal(bad(text)[0], src[0], text);
  assert.equal(bad("Wrote unit tests with Kubernetes for the billing module")[1], "Built Node.js REST API backend services used by 3 teams"); // geçerli kardeş madde yaşar
});

test("validate: madde silinmez, tekrarlanmaz, geçersiz from atılır; teknoloji/beceri yalnız yeniden sıralanır", () => {
  const out = validateTailor(
    {
      facts: [
        { id: "e-int", bullets: [{ from: 1, text: "Built Node.js REST API backend services used by 3 teams" }, { from: 1, text: "dup" }, { from: 9, text: "Wrote tests" }], tech: ["Node.js", "Kubernetes", "Git"] },
        { id: "k1", items: ["SQL", "node.js"] },
        { id: "nope", bullets: [{ from: 0, text: "x" }] },
      ],
    },
    input(),
  );
  assert.equal(texts(out, "e-int")?.length, 2); // 2 özgün madde de var
  assert.deepEqual(edit(out, "e-int")?.bullets?.map((b) => b.from), [1, 0]);
  assert.deepEqual(edit(out, "e-int")?.tech, ["Node.js", "Git", "Jest"]); // Kubernetes eklenmez, eksik Jest sona
  assert.deepEqual(edit(out, "k1")?.items, ["SQL", "Node.js", "Java"]);
  assert.equal(edit(out, "nope"), undefined);
});

test("validate: geçersiz özet/başlık atılır, özet ve başlık dışında hiç değişiklik yoksa null", () => {
  const out = validateTailor({ facts: [], summary: "Backend developer with Kubernetes experience at Google.", headline: "Principal Architect at Google" }, input({ facts: [FACTS[5]] }));
  assert.equal(out, null);
  const o2 = validateTailor({ facts: [], summary: "Junior developer who builds backend services.", headline: "Software Engineer" }, input({ facts: [FACTS[5]] }));
  assert.equal(o2, null); // değişmeyen metin değişiklik sayılmaz
});

test("parse: şema dışı çıktı reddedilir -> runSkill fallback'e düşer", async () => {
  const r = await runSkill(cvTailor, input(), { chat: async () => ({ foo: 1 }) });
  assert.equal(r.source, "fallback");
  const r2 = await runSkill(cvTailor, input(), { chat: async () => ({ facts: [{ id: "e-int", bullets: [{ from: 0, text: "Wrote Node.js unit tests for the billing module" }] }] }) });
  assert.equal(r2.source, "ai");
  assert.equal(texts(r2.output, "e-int")?.[0], "Wrote Node.js unit tests for the billing module");
  const r3 = await runSkill(cvTailor, input(), { available: false });
  assert.equal(r3.source, "fallback");
});

test("fixture: ilgili madde öne, kayıtta zaten olan teknoloji sona eklenir; doğrulamadan geçer, Var ile eklenen beceri de dayalıdır", () => {
  // Kafka onaylandı: Queue projesinin teknolojisinde (Var akışı); madde metninde yok.
  const inp = input({ required: ids("Kafka"), preferred: [], keywords: ["Kafka"], facts: FACTS });
  const fx = cvTailor.fixture!(inp)!;
  const p = edit(fx, "p1");
  assert.deepEqual(p?.bullets?.[0], { from: 0, text: "Message queue service, using Kafka" });
  const v = validateTailor(fx, inp)!;
  assert.deepEqual(edit(v, "p1")?.bullets?.[0], { from: 0, text: "Message queue service, using Kafka" }); // doğrulamayı geçti
  assert.match(v.summary ?? "", /Hands-on experience with Kafka\.$/);
  // Node.js tech'te yoksa eklenmez
  const none = cvTailor.fixture!(input({ required: ids("Kubernetes"), preferred: [], keywords: [] }))!;
  assert.ok(!JSON.stringify(none).includes("using"));
});

test("tailorCv fixtures: AI_FIXTURES yolu ağsız çalışır; applyTailor özgün gerçekleri değiştirmez", async () => {
  const inp = input({ required: ids("Kafka"), preferred: [], keywords: ["Kafka"] });
  const r = await tailorCv(inp, { fixtures: true });
  assert.equal(r.source, "fixture");
  const before = JSON.stringify(FACTS);
  const full = applyTailor(FACTS, r.output!, true);
  assert.equal(JSON.stringify(FACTS), before); // girdi kopyalanır
  const p = full.find((f) => f.id === "p1")!;
  assert.deepEqual(sourceBullets(p), ["Message queue service, using Kafka", "Handled 5000 messages per minute"]);
  assert.deepEqual(rewrittenBullets(FACTS, r.output!), ["Message queue service, using Kafka"]);
  // metin kapalıyken yalnız sıra uygulanır
  assert.deepEqual(sourceBullets(applyTailor(FACTS, r.output!, false).find((f) => f.id === "p1")!), ["Message queue service", "Handled 5000 messages per minute"]);
});
