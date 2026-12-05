import assert from "node:assert/strict";
import { test } from "node:test";
import { detectFields, isTechJob } from "./fields";

const has = (title: string, f: string, d = "") => assert.ok(detectFields(title, d).includes(f as never), `${title} -> ${detectFields(title, d)}`);

test("backend", () => {
  has("Senior Backend Engineer", "backend");
  has("Java Developer", "backend");
  has("Backend Geliştirici", "backend");
  has("Node.js Developer", "backend");
  has(".NET Developer", "backend");
});
test("frontend / fullstack / mobile", () => {
  has("Front-End Developer (React)", "frontend");
  has("Full Stack Engineer", "fullstack");
  has("Fullstack Developer", "fullstack");
  has("Mobil Uygulama Geliştirici (Flutter)", "mobile");
  has("Android Engineer", "mobile");
});
test("devops, network, security", () => {
  has("DevOps Engineer", "devops");
  has("Site Reliability Engineer", "devops");
  has("Ağ Mühendisi", "network");
  has("Sistem Yöneticisi", "network");
  has("Network Engineer - Cisco", "network");
  has("Siber Güvenlik Uzmanı", "security");
  has("Application Security Engineer", "security");
});
test("data, embedded, qa, game, it_support", () => {
  has("Veri Bilimci", "data");
  has("Machine Learning Engineer", "data");
  has("Gömülü Yazılım Mühendisi", "embedded");
  has("Firmware Engineer", "embedded");
  has("Yazılım Test Mühendisi", "qa");
  has("QA Automation Engineer", "qa");
  has("Unity Developer", "game");
  has("Oyun Geliştirici", "game");
  has("Teknik Destek Uzmanı", "it_support");
  has("IT Support Specialist", "it_support");
});
test("genel yazılım unvanı: varsayılan backend+fullstack, açıklama ile daraltılır", () => {
  assert.deepEqual(detectFields("Software Engineer"), ["backend", "fullstack"]);
  assert.deepEqual(detectFields("Yazılım Geliştirici"), ["backend", "fullstack"]);
  const d = "We build React and TypeScript interfaces. React hooks, Angular migration, frontend performance.";
  assert.deepEqual(detectFields("Software Engineer", d), ["frontend"]);
});
test("teknik olmayan ilanlar elenir", () => {
  for (const t of ["Satış Sorumlusu", "Sales Manager", "Muhasebe Uzmanı", "Data Entry Specialist", "Veri Giriş Elemanı", "Security Guard", "Garson", "Kalite Kontrol Operatörü"])
    assert.equal(isTechJob(t), false, t);
  // başlık teknik değilse açıklamadaki terimler tek başına yetmez
  assert.equal(isTechJob("Sales Manager", "backend backend frontend react react"), false);
});
test("başlık alanı açıklamaya baskındır", () => {
  assert.deepEqual(detectFields("iOS Developer", "backend backend backend java java"), ["mobile"]);
});
test("isTechJob", () => {
  assert.equal(isTechJob("Bilgisayar Mühendisi"), true);
  assert.equal(isTechJob("Data Analyst"), true);
});
