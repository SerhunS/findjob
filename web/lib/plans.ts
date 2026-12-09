import { AI_DAILY_LIMIT } from "./ai-quota";

// Üyelik planları: tek kaynak. Ödeme yok; satın alma düğmeleri "Ödeme yakında" ile kapalı.
export const PERIODS = ["monthly", "quarterly"] as const;
export type Period = (typeof PERIODS)[number];
export type Audience = "individual" | "student";

export const FREE_PLAN = {
  name: "Ücretsiz",
  price: 0,
  features: ["Günde 10 eşleşme", "1 CV", `Günde ${AI_DAILY_LIMIT} AI işlemi`, "İş takibi"],
} as const;

/** Standart ve Öğrenci aynı Pro özelliklerini taşır. */
export const PRO_FEATURES = [
  "Sınırsız eşleşme ve eşleşme raporu",
  "İlana özel CV ve ön yazı",
  "Başvuru paketi",
  "Chrome eklentisi (yakında)",
  "Günde 20 AI işlemi",
] as const;

export const PAID_PLANS: Record<Audience, { name: string; monthly: number; quarterly: number; needsStudent: boolean }> = {
  individual: { name: "Standart", monthly: 149, quarterly: 379, needsStudent: false },
  student: { name: "Öğrenci", monthly: 75, quarterly: 180, needsStudent: true },
};

/** 3 aylık fiyatın aylık x3'e göre tasarruf yüzdesi. */
export const savingsPercent = (p: { monthly: number; quarterly: number }) => Math.round((1 - p.quarterly / (3 * p.monthly)) * 100);
/** 3 aylık planın aylık karşılığı (yuvarlanmış). */
export const perMonth = (p: { quarterly: number }) => Math.round(p.quarterly / 3);
export const priceOf = (p: { monthly: number; quarterly: number }, period: Period) => (period === "monthly" ? p.monthly : p.quarterly);
