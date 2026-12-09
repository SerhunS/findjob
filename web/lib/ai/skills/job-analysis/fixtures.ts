// Etiketli sentetik ilan örnekleri (gerçek kişi/firma verisi yok; tipik TR/EN ilanların özgün yazımı).
// expect: kural tabanlı yedeğin (rulesAnalysis) mutlaka bulması gerekenler; aiExpect: ek olarak yapay zekânın bulması beklenenler (yalnız elle eval: scripts/job-analysis-eval.ts).
import type { RequirementKind, EduId, JobAnalysis } from "../../../job-analysis";
import type { Field } from "../../../taxonomy";
import { flat } from "../../../job-analysis";

export type Want = { kind: RequirementKind; has: string; must?: boolean; years?: number; level?: EduId; lang?: string };
export type Fixture = {
  id: string;
  title: string;
  source: string;
  description: string;
  isSoftware: boolean;
  fields?: Field[];
  expect: Want[];
  aiExpect?: Want[];
};

export const FIXTURES: Fixture[] = [
  {
    id: "gida-muhendisi",
    title: "Gıda Mühendisi",
    source: "kariyer.net",
    isSoftware: false,
    description: `Şirketimiz hakkında
Bölgenin önde gelen süt ürünleri üreticilerinden biriyiz.

Görev ve Sorumluluklar
- Üretim hattında gıda güvenliği ve kalite standartlarının uygulanmasını sağlamak
- Üretim süreçlerini izlemek ve raporlamak
- Yeni ürün geliştirme çalışmalarına destek vermek

Aranan Nitelikler
- Gıda Mühendisliği bölümünden mezun olmak
- En az 3 yıl gıda üretiminde deneyim sahibi olmak
- HACCP ve ISO 22000 sistemlerine hakim olmak
- Vardiyalı çalışmaya uygun olmak
- B sınıfı ehliyet sahibi olmak
- Tercihen İngilizce bilgisi

Sunduklarımız
- Yemek ve servis imkanı`,
    expect: [
      { kind: "education", has: "gida mühendisliği", level: "lisans", must: true },
      { kind: "experience", has: "3", years: 3, must: true },
      { kind: "certificate", has: "haccp", must: true },
      { kind: "certificate", has: "iso 22000", must: true },
      { kind: "work_mode", has: "vardiya", must: true },
      { kind: "license", has: "b sınıfı", must: true },
      { kind: "language", has: "ingilizce", lang: "en", must: false },
    ],
  },
  {
    id: "node-backend",
    title: "Senior Backend Developer (Node.js)",
    source: "kariyer.net",
    isSoftware: true,
    fields: ["backend"],
    description: `Pozisyon hakkında
Ödeme sistemleri üzerinde çalışan ekibimize backend geliştirici arıyoruz.

Sorumluluklar
- Node.js ile yüksek trafikli servisler geliştirmek
- PostgreSQL ve Redis üzerinde veri modelleri tasarlamak
- Kod incelemelerine katılmak ve mimari kararlara katkı vermek

Aranan Nitelikler
- Bilgisayar Mühendisliği veya ilgili bölümlerden lisans mezunu olmak
- En az 5 yıl backend geliştirme deneyimi
- Node.js, TypeScript ve REST API tasarımında deneyimli olmak
- PostgreSQL bilgisi
- Docker ve CI/CD süreçlerine aşina olmak
- İyi derecede İngilizce bilmek

Tercih Edilen Nitelikler
- Kubernetes deneyimi

Çalışma Şekli
- Hibrit çalışma modeli: haftada 3 gün ofis`,
    expect: [
      { kind: "skill", has: "node.js", must: true },
      { kind: "skill", has: "typescript", must: true },
      { kind: "skill", has: "postgresql", must: true },
      { kind: "skill", has: "docker", must: true },
      { kind: "skill", has: "kubernetes", must: false },
      { kind: "experience", has: "5", years: 5, must: true },
      { kind: "education", has: "bilgisayar mühendisliği", level: "lisans", must: true },
      { kind: "language", has: "ingilizce", lang: "en", must: true },
    ],
    aiExpect: [{ kind: "work_mode", has: "hibrit" }],
  },
  {
    id: "qa-en",
    title: "QA Engineer",
    source: "greenhouse:acme",
    isSoftware: true,
    fields: ["qa"],
    description: `About the role
We are looking for a QA Engineer to join our product team.

What you will do
- Design and execute test plans for web applications
- Build automated tests with Cypress and Playwright
- Report and track defects in Jira

Requirements
- 3+ years of experience in software testing
- Experience with Cypress or Playwright and API testing with Postman
- Familiarity with CI pipelines such as GitHub Actions
- Bachelor's degree in Computer Science or a related field
- Fluent English

Nice to have
- ISTQB certification
- Experience with k6 performance testing

Benefits
- Private health insurance and remote work options`,
    expect: [
      { kind: "experience", has: "3", years: 3, must: true },
      { kind: "skill", has: "cypress", must: true },
      { kind: "skill", has: "playwright", must: true },
      { kind: "skill", has: "postman", must: true },
      { kind: "education", has: "computer science", level: "lisans", must: true },
      { kind: "language", has: "ingilizce", lang: "en", must: true },
      { kind: "skill", has: "istqb", must: false },
    ],
  },
  {
    id: "it-destek",
    title: "Teknik Destek Uzmanı (IT)",
    source: "kariyer.net",
    isSoftware: true,
    fields: ["it_support"],
    description: `Sorumluluklar
- Kullanıcılardan gelen teknik destek taleplerini karşılamak
- Windows ve Active Directory üzerinde kullanıcı yönetimi yapmak
- Yazıcı, ağ ve donanım arızalarına müdahale etmek

Aranan Nitelikler
- Meslek yüksekokulu veya üniversitelerin bilgisayar programcılığı, bilgisayar teknolojileri bölümlerinden mezun
- En az 2 yıl IT destek deneyimi
- Windows Server, Active Directory ve Office 365 bilgisine sahip
- Vardiyalı çalışabilecek
- B sınıfı ehliyet sahibi
- Askerlik görevini tamamlamış`,
    expect: [
      { kind: "education", has: "", level: "onlisans", must: true },
      { kind: "experience", has: "2", years: 2, must: true },
      { kind: "skill", has: "active directory", must: true },
      { kind: "work_mode", has: "vardiya", must: true },
      { kind: "license", has: "b sınıfı", must: true },
    ],
  },
  {
    id: "devops-hybrid",
    title: "DevOps Engineer - Istanbul",
    source: "lever:fx",
    isSoftware: true,
    fields: ["devops"],
    description: `What you'll do
- Operate our Kubernetes clusters on AWS
- Write infrastructure as code with Terraform
- Improve observability using Prometheus and Grafana

What you'll need
- 4 years of hands-on DevOps experience
- Strong knowledge of Kubernetes, Terraform and AWS
- Scripting in Python or Bash
- Willing to travel occasionally. We work in a hybrid model with two office days.
- Upper-intermediate English

Bonus points
- CKA certification
- Experience with ArgoCD`,
    expect: [
      { kind: "experience", has: "4", years: 4, must: true },
      { kind: "skill", has: "kubernetes", must: true },
      { kind: "skill", has: "terraform", must: true },
      { kind: "skill", has: "aws", must: true },
      { kind: "skill", has: "cka", must: false },
      { kind: "work_mode", has: "hibrit", must: true },
      { kind: "work_mode", has: "seyahat", must: true },
    ],
  },
  {
    id: "makine-muhendisi",
    title: "Makine Mühendisi",
    source: "kariyer.net",
    isSoftware: false,
    description: `Görevler
- Ürün tasarımı için SolidWorks ile 3D modelleme ve teknik resim hazırlamak
- Prototip üretim süreçlerini takip etmek

Nitelikler
- Makine Mühendisliği lisans mezunu
- 2-4 yıl tasarım deneyimi
- SolidWorks ve AutoCAD kullanabilen
- İyi derecede İngilizce
- Gerektiğinde seyahat engeli olmayan

Tercih sebebi
- Yüksek lisans
- ANSYS bilgisi`,
    expect: [
      { kind: "education", has: "makine mühendisliği", level: "lisans", must: true },
      { kind: "experience", has: "2", years: 2, must: true },
      { kind: "skill", has: "solidworks", must: true },
      { kind: "skill", has: "autocad", must: true },
      { kind: "skill", has: "ansys", must: false },
      { kind: "language", has: "ingilizce", lang: "en", must: true },
      { kind: "work_mode", has: "seyahat", must: true },
    ],
  },
  {
    id: "frontend-react",
    title: "Frontend Developer (React)",
    source: "kariyer.net",
    isSoftware: true,
    fields: ["frontend"],
    description: `Aranan Nitelikler
- React ve TypeScript ile en az 3 yıl deneyim
- HTML, CSS ve modern JavaScript'e hakim olmak
- Git kullanımında yetkin
- Responsive arayüz geliştirme deneyimi

Tercih Edilen Nitelikler
- Next.js deneyimi
- Jest ile birim test yazmış olmak

Uzaktan çalışma imkanı mevcuttur.`,
    expect: [
      { kind: "experience", has: "3", years: 3, must: true },
      { kind: "skill", has: "react", must: true },
      { kind: "skill", has: "typescript", must: true },
      { kind: "skill", has: "next.js", must: false },
      { kind: "skill", has: "jest", must: false },
    ],
  },
  {
    id: "data-yl",
    title: "Data Scientist",
    source: "ashby:fx",
    isSoftware: true,
    fields: ["data"],
    description: `Responsibilities
- Build and deploy machine learning models for demand forecasting
- Work with large datasets in SQL and Python

Qualifications
- Master's degree in Statistics, Computer Science or a related quantitative field
- 3 years of experience with Python, pandas and scikit-learn
- Strong SQL skills
- Written and spoken English

Preferred
- Experience with Airflow or dbt
- PhD is a plus`,
    expect: [
      { kind: "education", has: "", level: "yuksek_lisans", must: true },
      { kind: "experience", has: "3", years: 3, must: true },
      { kind: "skill", has: "python", must: true },
      { kind: "skill", has: "sql", must: true },
      { kind: "skill", has: "airflow", must: false },
      { kind: "language", has: "ingilizce", lang: "en", must: true },
    ],
  },
  {
    id: "elektrik-teknisyeni",
    title: "Elektrik Teknisyeni",
    source: "kariyer.net",
    isSoftware: false,
    description: `Görev Tanımı
- Fabrika elektrik panolarının bakım ve onarımı
- PLC kontrollü hatlarda arıza giderme

Aranan Nitelikler
- Meslek lisesi elektrik bölümü mezunu
- En az 3 yıl sanayi tesislerinde çalışma deneyimi
- PLC bilgisi (Siemens)
- Vardiyalı çalışabilecek
- SRC belgesi ve B sınıfı ehliyet`,
    expect: [
      { kind: "education", has: "", level: "lise", must: true },
      { kind: "experience", has: "3", years: 3, must: true },
      { kind: "skill", has: "plc", must: true },
      { kind: "work_mode", has: "vardiya", must: true },
      { kind: "license", has: "b sınıfı", must: true },
    ],
    aiExpect: [{ kind: "license", has: "src" }],
  },
  {
    id: "mobil-flutter",
    title: "Mobile Developer - Flutter",
    source: "kariyer.net",
    isSoftware: true,
    fields: ["mobile"],
    description: `Biz kimiz
Bir fintek girişimiyiz ve mobil bankacılık uygulaması geliştiriyoruz.

Nitelikler
- Flutter ve Dart ile en az 2 yıl uygulama geliştirme deneyimi
- REST API entegrasyonu deneyimi
- Firebase kullanmış olmak
- Yayınlanmış en az bir uygulamaya sahip olmak

Tercih Edilen Nitelikler
- Swift veya Kotlin bilgisi
- CI/CD deneyimi`,
    expect: [
      { kind: "experience", has: "2", years: 2, must: true },
      { kind: "skill", has: "flutter", must: true },
      { kind: "skill", has: "firebase", must: true },
      { kind: "skill", has: "swift", must: false },
      { kind: "skill", has: "kotlin", must: false },
    ],
  },
  {
    id: "kisa-ilan",
    title: "Yazılım Geliştirici",
    source: "manual",
    isSoftware: true,
    description: "Ekibimize yazılım geliştirici arıyoruz.",
    expect: [],
  },
];

/** Beklenenlerden hangileri çıktıda var? (kind + etiket parçası + isteğe bağlı must/years/level/lang). */
export function checkWants(a: JobAnalysis, wants: Want[]): { hit: Want[]; miss: Want[] } {
  const hit: Want[] = [];
  const miss: Want[] = [];
  for (const w of wants) {
    const ok = a.requirements.some(
      (r) =>
        r.kind === w.kind &&
        flat(r.text + " " + (r.department ?? "")).includes(flat(w.has)) &&
        (w.must === undefined || r.must === w.must) &&
        (w.years === undefined || r.years === w.years) &&
        (w.level === undefined || r.level === w.level) &&
        (w.lang === undefined || r.lang === w.lang),
    );
    (ok ? hit : miss).push(w);
  }
  return { hit, miss };
}
