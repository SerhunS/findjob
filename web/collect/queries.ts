// Profillerdeki (alan × konum) çiftlerinden LinkedIn/JSearch/Apify arama sorguları; stajyer/yeni mezun profilleri için ek varyant.
import { PLACES } from "../lib/places";

const FIELD_TERM: Record<string, string> = {
  backend: "backend developer",
  frontend: "frontend developer",
  fullstack: "full stack developer",
  mobile: "mobile developer",
  devops: "devops engineer",
  network: "network engineer",
  security: "cyber security engineer",
  data: "data engineer",
  embedded: "embedded software engineer",
  qa: "QA test engineer",
  game: "game developer",
  it_support: "IT support",
  all_engineering: "engineer",
};
// Türkçe unvan varyantı (yalnız Türkiye sorgularında): Türk firmaları ilanı çoğu zaman Türkçe başlıkla açar.
const FIELD_TERM_TR: Record<string, string> = {
  backend: "backend geliştirici",
  frontend: "frontend geliştirici",
  fullstack: "full stack geliştirici",
  mobile: "mobil uygulama geliştirici",
  network: "network uzmanı",
  security: "siber güvenlik uzmanı",
  data: "veri mühendisi",
  embedded: "gömülü yazılım mühendisi",
  qa: "yazılım test uzmanı",
  game: "oyun geliştirici",
  it_support: "bilgi işlem destek uzmanı",
  all_engineering: "yazılım mühendisi",
};
const INTERN_TERM = "stajyer intern yeni mezun";
const TR_CITY = new Map(PLACES.filter((p) => p.countryCode === "TR" && p.city).map((p) => [p.code, p.city!]));

export type ProfileCombo = { seniority: string[]; fields: string[]; locations?: string[] };

// shortcut: yalnız Türkiye konumları sorguya girer (JSearch country=tr, Apify location=Turkey); yurt dışı kodları atlanır.
const placesOf = (locations: string[] = []) => {
  const names = locations.flatMap((c) => (TR_CITY.has(c) ? [TR_CITY.get(c)!] : []));
  return names.length ? names : ["Türkiye"];
};

/** Tekil sorgular; çok profilde geçen önce (öncelik), eşitlikte alfabetik (deterministik). */
export function buildQueries(profiles: ProfileCombo[]): string[] {
  const count = new Map<string, number>();
  for (const p of profiles) {
    const intern = p.seniority.some((s) => s === "intern" || s === "new_grad");
    for (const f of p.fields)
      if (FIELD_TERM[f])
        for (const place of placesOf(p.locations))
          for (const term of [FIELD_TERM[f], ...(FIELD_TERM_TR[f] ? [FIELD_TERM_TR[f]] : [])])
            for (const q of [`${term} ${place}`, ...(intern ? [`${term} ${INTERN_TERM} ${place}`] : [])]) count.set(q, (count.get(q) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr")).map(([q]) => q);
}
