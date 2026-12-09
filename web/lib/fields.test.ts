import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyTitle, detectFields, isEngineeringJob, isNonSoftwareEngineering, isTechJob } from "./fields";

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

test("teknik olmayan unvanlar elenir, teknikler kalır (≥20 unvan)", () => {
  const out = [
    "Industry Executive, Intel Community (AI Transformation)",
    "Account Executive, Data Cloud",
    "Senior Sales Specialist, AI Platform",
    "Enterprise Account Executive - Data & AI",
    "Product Marketing Manager, Machine Learning",
    "Marketing Data Analyst",
    "Recruiter, Engineering",
    "Technical Recruiter - AI",
    "Human Resources Business Partner, Data Org",
    "HR Data Analyst",
    "Finance Manager, Cloud Infrastructure",
    "Legal Counsel, AI",
    "Customer Success Manager, Data",
    "Business Development Manager, Cybersecurity",
    "Satış Uzmanı, Yapay Zeka Çözümleri",
    "Pazarlama Müdürü - Bulut",
    "İK Uzmanı (Yazılım Ekibi)",
    "Muhasebe Uzmanı, Veri Giriş",
    "Data Entry Operator",
    "Partnerships Lead, AI",
  ];
  for (const t of out) assert.equal(isTechJob(t), false, t);
  const keep = [
    "Backend Developer",
    "Senior Data Engineer",
    "Machine Learning Engineer",
    "Software Engineer, Sales Platform",
    "Marketing Software Engineer",
    "Yazılım Geliştirici",
    "Siber Güvenlik Uzmanı",
    "Finance Systems Software Engineer",
    "DevOps Engineer, Customer Platform",
    "QA Engineer",
  ];
  for (const t of keep) assert.equal(isTechJob(t), true, t);
});

test("classifyTitle: mühendis unvanlı teknik olmayan sözcük belirsizdir", () => {
  assert.equal(classifyTitle("Sales Engineer, Data Platform"), "ambiguous");
  assert.equal(classifyTitle("Customer Success Engineer, Data Cloud"), "ambiguous");
  assert.equal(classifyTitle("Account Executive, Data Cloud"), "non_tech");
  assert.equal(classifyTitle("Backend Developer"), "tech");
});

test("S-4: mobil teknisyen / servis / mekanik unvanları Mobil (uygulama) alanı almaz; gerçek mobil unvanlar alır", () => {
  for (const t of ["Otokoç Kamyon-Mekanik Mobil Teknisyeni", "Mobil Servis Teknisyeni", "Mobile Technician", "Servis Teknisyeni (Mobil Ekip)", "Mobil Usta"]) assert.deepEqual(detectFields(t), [], t);
  has("Mobil Uygulama Geliştirici", "mobile");
  has("Android Developer", "mobile");
  has("Mobile Technician - iOS App Testing", "mobile");
});

test("meslek: yazılım dışı mühendislikler alan almaz (elektrik/elektronik/bakım/gıda...), gömülü yazılım/firmware/network kalır", () => {
  for (const t of [
    "Elektrik Elektronik Mühendisi",
    "Elektrik Elektronik Mühendisi (Gömülü Sistemler)",
    "Elektrik Bakım Mühendisi",
    "Elektronik Tasarım Mühendisi (PCB)",
    "Electronics Engineer - FPGA",
    "Electrical Engineer, Embedded Systems",
    "Gıda Mühendisi",
    "Makine Mühendisi",
    "Bakım Mühendisi (Network Altyapı)",
    "Üretim Mühendisi - Mikro Kontrolcü",
  ])
    assert.deepEqual(detectFields(t), [], t);
  has("Gömülü Yazılım Mühendisi", "embedded");
  has("Embedded Software Engineer", "embedded");
  has("Firmware Engineer", "embedded");
  has("Network Engineer", "network");
  has("Endüstri 4.0 Yazılım Geliştirici", "backend");
  assert.ok(detectFields("Yazılım Kalite Mühendisi").length > 0);
  assert.equal(isNonSoftwareEngineering("Gömülü Yazılım Mühendisi"), false);
  assert.equal(isNonSoftwareEngineering("Elektrik Elektronik Mühendisi"), true);
  assert.equal(isNonSoftwareEngineering("Makine Öğrenmesi Mühendisi"), false);
  // Toplama bu ilanları yine saklar (mühendislik unvanı), yalnız yazılım alanı almazlar.
  assert.equal(isEngineeringJob("Elektrik Elektronik Mühendisi"), true);
  assert.equal(classifyTitle("Elektrik Elektronik Mühendisi"), "non_tech");
});
