// Profillerdeki (alan, seviye) çiftlerinden LinkedIn/JSearch/Apify arama sorguları; her gece sıradaki dilim alınır.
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
const SENIORITY_TERM: Record<string, string> = { intern: "intern", new_grad: "graduate", junior: "junior", mid: "mid level", senior: "senior" };

export type ProfileCombo = { seniority: string[]; fields: string[] };

/** Tekil sorgular, sıralı (deterministik). */
export function buildQueries(profiles: ProfileCombo[]): string[] {
  const set = new Set<string>();
  for (const p of profiles)
    for (const f of p.fields)
      for (const s of p.seniority) if (FIELD_TERM[f] && SENIORITY_TERM[s]) set.add(`${FIELD_TERM[f]} ${SENIORITY_TERM[s]} Türkiye`);
  return [...set].sort();
}

/** Gün numarasına göre dönen n'lik dilim: ardışık geceler farklı sorgular alır, hepsi dönüşümlü gezilir. */
export function rotate<T>(all: T[], n: number, now = new Date()): T[] {
  if (!all.length || n <= 0) return [];
  const take = Math.min(n, all.length);
  const start = (Math.floor(now.getTime() / 86_400_000) * take) % all.length;
  return Array.from({ length: take }, (_, i) => all[(start + i) % all.length]);
}
