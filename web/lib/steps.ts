// Başlangıç akışı: 5 adım, 3 sayfa. KVKK + seviye + alan tek sayfada (/baslangic/hedef) ilerler ve
// tek eylemle kaydedilir: profile tablosu seviye/alan boş satıra izin vermez, satır ancak ikisiyle doğar.
export const STEPS = [
  { key: "kvkk", label: "KVKK", page: "hedef" },
  { key: "seviye", label: "Seviye", page: "hedef" },
  { key: "alan", label: "Alan", page: "hedef" },
  { key: "tercihler", label: "Tercihler", page: "tercihler" },
  { key: "gercekler", label: "Gerçekler", page: "gercekler" },
] as const;

export const PAGES = ["hedef", "tercihler", "gercekler"] as const;
export type Page = (typeof PAGES)[number];

/** profile.onboarding_step bu değere ulaşınca başlangıç tamamdır. Satır yoksa adım 0 sayılır. */
export const ONBOARDING_DONE = PAGES.length;

/** Kaydedilmiş adıma göre devam edilecek sayfa; tamamlandıysa null. */
export function resumePage(step: number): Page | null {
  return PAGES[step] ?? null;
}

/** Kullanıcının açabileceği en ileri sayfa mı? (geri dönmek serbest, ileri atlamak değil) */
export function pageAllowed(page: Page, step: number): boolean {
  return PAGES.indexOf(page) <= Math.min(step, ONBOARDING_DONE - 1);
}
