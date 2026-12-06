// Yerel geliştirme / e2e için tamamen sentetik veri (gerçek kişi, firma ya da e-posta yok).
import type { Sql } from "postgres";
import { jobGeo } from "../lib/geo";

const COMPANIES: [string, string, string, string, string][] = [
  ["c-acme", "Acme Yazılım", "acme-yazilim", "Türkiye", "İstanbul"],
  ["c-birlik", "Birlik Teknoloji", "birlik-teknoloji", "Türkiye", "Ankara"],
  ["c-cetvel", "Cetvel Elektronik", "cetvel-elektronik", "Türkiye", "Bursa"],
  ["c-delta", "Delta Bilişim", "delta-bilisim", "Almanya", "Berlin"],
  ["c-ege", "Ege Veri Labs", "ege-veri-labs", "Türkiye", "İzmir"],
  ["c-fidan", "Fidan Mobil", "fidan-mobil", "Türkiye", "İstanbul"],
  ["c-gri", "Gri Güvenlik", "gri-guvenlik", "Türkiye", "Ankara"],
  ["c-bos", "Boş Havuz Ltd", "bos-havuz", "Hollanda", "Amsterdam"], // açık ilanı yok: "Hedef firmalar"
];

// [no, başlık, firma, yer, uzaktan, seviye, alanlar, kaynak, ilk görülme (gün önce), kapalı]
type J = [number, string, string, string | null, boolean, string, string[], string, number, boolean?];
export const JOBS: J[] = [
  [1, "Backend Developer", "c-acme", "İstanbul", false, "junior", ["backend"], "kariyer", 0],
  [2, "Senior Backend Engineer", "c-acme", "Uzaktan", true, "senior", ["backend"], "greenhouse:acme", 0],
  [3, "Frontend Developer Intern", "c-birlik", "Ankara", false, "intern", ["frontend"], "lever:birlik", 1],
  [4, "Elektrik-Elektronik Mühendisliği Stajyeri", "c-cetvel", "Bursa", false, "intern", [], "kariyer", 0],
  [5, "Makine Mühendisliği Stajı", "c-cetvel", "İzmir", false, "intern", [], "kariyer", 1],
  [6, "Fullstack Developer", "c-delta", "Berlin", false, "unknown", ["fullstack", "backend"], "greenhouse:delta", 0],
  [7, "DevOps Engineer", "c-delta", "Uzaktan", true, "mid", ["devops"], "remotive", 2],
  [8, "Data Analyst", "c-ege", "İzmir", false, "junior", ["data"], "kariyer", 1],
  [9, "Machine Learning Engineer", "c-ege", "Uzaktan", true, "senior", ["data"], "remotive", 1],
  [10, "Mobile Developer (Flutter)", "c-fidan", "İstanbul", false, "mid", ["mobile"], "kariyer", 0],
  [11, "QA Engineer - Yeni Mezun", "c-fidan", "İstanbul", false, "new_grad", ["qa"], "kariyer", 0],
  [12, "Siber Güvenlik Analisti", "c-gri", "Ankara", false, "junior", ["security"], "kariyer", 2],
  [13, "Network Engineer", "c-gri", "Ankara", false, "mid", ["network"], "kariyer", 1],
  [14, "IT Support Specialist", "c-delta", "Berlin", false, "junior", ["it_support"], "greenhouse:delta", 2],
  [15, "Embedded Software Intern", "c-cetvel", "Bursa", false, "intern", ["embedded"], "kariyer", 0],
  [16, "Game Developer", "c-birlik", "Uzaktan", true, "mid", ["game"], "lever:birlik", 1],
  [17, "Backend Developer (eski ilan)", "c-acme", "İstanbul", false, "junior", ["backend"], "kariyer", 20],
  [18, "Backend Engineer (kapandı)", "c-acme", "İstanbul", false, "mid", ["backend"], "kariyer", 1, true],
  [19, "Frontend Developer", "c-birlik", "Uzaktan", true, "junior", ["frontend"], "remotive", 0],
  [20, "Java Developer", "c-acme", "İstanbul", false, "mid", ["backend"], "kariyer", 5],
];

export async function seedDemo(sql: Sql) {
  for (const [id, name, norm, country, city] of COMPANIES) {
    await sql`insert into company (id, name, normalized_name, domain, website, country, city, source)
              values (${id}, ${name}, ${norm}, ${`${norm}.example`}, ${`https://${norm}.example`}, ${country}, ${city}, 'seed')
              on conflict do nothing`;
    await sql`insert into company_evidence (id, company_id, kind, value, source_url, verified_at)
              values (${`ev-${id}-w`}, ${id}, 'website', ${`https://${norm}.example`}, null, now()),
                     (${`ev-${id}-m`}, ${id}, 'email', ${`ik@${norm}.example`}, ${`https://${norm}.example/iletisim`}, null)
              on conflict do nothing`;
  }
  const names = new Map(COMPANIES.map((c) => [c[0], c[1]]));
  for (const [no, title, cid, location, remote, seniority, fields, source, ago, closed] of JOBS) {
    const seen = new Date(Date.now() - ago * 86_400_000 - no * 60_000); // no: sıralama deterministik olsun
    const id = `job-${String(no).padStart(2, "0")}`;
    const g = jobGeo({ location, source, remote, title });
    await sql`insert into job (id, source, external_id, url, title, company_id, company_name, location, country, remote, places, country_codes, work_mode, all_turkey, tr_eligible, seniority, fields, description, posted_at, first_seen_at, last_seen_at, closed_at)
              values (${id}, ${source}, ${id}, ${`https://ilan.example/${id}`}, ${title}, ${cid}, ${names.get(cid)!}, ${location}, ${COMPANIES.find((c) => c[0] === cid)![3]}, ${remote}, ${g.places}::text[], ${g.countryCodes}::text[], ${g.workMode}, ${g.allTurkey}, ${g.trEligible}, ${seniority}, ${fields}::text[],
                      ${`${title} için örnek açıklama.\n\nSorumluluklar:\n- Ekiple birlikte çalışmak\n- Kod gözden geçirmek`}, ${seen.toISOString()}::timestamptz, ${seen.toISOString()}::timestamptz, ${seen.toISOString()}::timestamptz, ${closed ? new Date().toISOString() : null}::timestamptz)
              on conflict do nothing`;
  }
}
