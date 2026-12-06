import assert from "node:assert/strict";
import { test } from "node:test";
import { sameWord, stem, terms, tokenize } from "./tokens";
import { findSkills, phrasesOf, SKILLS, skillName } from "./skills";

const found = (s: string) => findSkills(s).map(skillName);

test("sözlük: yaklaşık 600 terim, iki sektör, her terimin sektör anahtarı var", () => {
  assert.ok(SKILLS.length >= 580 && SKILLS.length <= 700, `terim sayısı ${SKILLS.length}`);
  assert.deepEqual([...new Set(SKILLS.map((s) => s.sector))].sort(), ["engineering", "it"]);
  assert.ok(SKILLS.every((s) => s.name && s.sector && Array.isArray(s.aliases)));
});

test("sözlük: aynı belirteç öbeği iki farklı terime bağlanmaz", () => {
  const seen = new Map<string, string>();
  for (const t of SKILLS) {
    for (const a of phrasesOf(t)) {
      const k = tokenize(a).join(" ");
      if (!k) continue;
      assert.ok(!seen.has(k) || seen.get(k) === t.name, `"${a}" hem ${seen.get(k)} hem ${t.name} için tanımlı`);
      seen.set(k, t.name);
    }
  }
});

test("eşanlamlı: k8s = Kubernetes, JS = JavaScript, ağ yönetimi = Network Administration", () => {
  assert.deepEqual(found("k8s"), ["Kubernetes"]);
  assert.deepEqual(found("JS"), ["JavaScript"]);
  assert.deepEqual(found("Ağ yönetimi deneyimi"), ["Network Administration"]);
  assert.deepEqual(found("AĞ YÖNETİMİ"), ["Network Administration"]);
  assert.deepEqual(found("network administration"), ["Network Administration"]);
});

test("c++, c#, .net, node.js, ci/cd, pl/sql doğru tanınır", () => {
  assert.deepEqual(found("C++, C# ve .NET Core, Node.js, CI/CD, PL/SQL"), ["C++", "C#", ".NET", "Node.js", "CI/CD", "PL/SQL"]);
});

test("en uzun eşleşme: node.js içindeki 'js' ayrıca JavaScript sayılmaz; 'next.js' Next.js", () => {
  assert.deepEqual(found("node.js"), ["Node.js"]);
  assert.deepEqual(found("Next.js ve react"), ["Next.js", "React"]);
  assert.deepEqual(found("T-SQL"), ["Microsoft SQL Server"]);
});

test("Türkçe ekler: Docker'ı, Pythonda, Kubernetes'te, dockerlar", () => {
  assert.deepEqual(found("Docker'ı ve Pythonda Kubernetes'te dockerlar"), ["Docker", "Python", "Kubernetes"]);
});

test("yalancı eşleşme yok: java != javascript, 'go' sözcüğü Go değil, 'good' içinde go yok", () => {
  assert.deepEqual(found("javascript"), ["JavaScript"]);
  assert.deepEqual(found("we go to a good place, node of the tree"), []);
  assert.deepEqual(found("go developer ve golang"), ["Go"]);
});

test("mühendislik sektörü: SolidWorks, sonlu elemanlar, PLC, Six Sigma", () => {
  const f = found("SolidWorks ve sonlu elemanlar analizi, Siemens PLC programlama, 6 sigma");
  assert.deepEqual(f.sort(), ["Finite Element Analysis", "PLC", "SolidWorks", "Six Sigma"].sort());
});

test("tokenize: aksan, nokta ve eğik çizgi", () => {
  assert.deepEqual(tokenize("Çalışma .NET c++ ci/cd Node.js 3.5"), ["calisma", "dotnet", "c++", "ci", "cd", "node", "js", "3.5"]);
  assert.deepEqual(tokenize("Python'da İSTANBUL"), ["python", "da", "istanbul"]);
});

test("stem ve terms: çoğul ve hal ekleri kırpılır, kısa sözcük ve sayı değişmez, durak sözcük atılır", () => {
  assert.equal(stem("developers"), "develop");
  assert.equal(stem("sunucular"), "sunucu");
  assert.equal(stem("test"), "test");
  assert.equal(stem("k8s"), "k8s");
  assert.deepEqual(terms("The team and 2024 developers"), ["develop"]);
  assert.ok(sameWord("pythonda", "python"));
  assert.ok(!sameWord("javascript", "java"));
});
