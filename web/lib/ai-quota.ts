// Yapay zekâ ayıklama günlük sınırı: kullanıcı başına, İstanbul gününe göre.
export const AI_DAILY_LIMIT = 5;

export const istanbulDay = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(now); // YYYY-MM-DD

/** Bugün için hak kaldıysa yeni sayaç durumunu, kalmadıysa null döndürür. Yeni gün sayacı sıfırlar. */
export function takeAiQuota(state: { day: string | null; count: number | null }, now: Date): { day: string; count: number } | null {
  const day = istanbulDay(now);
  const used = state.day === day ? (state.count ?? 0) : 0;
  return used >= AI_DAILY_LIMIT ? null : { day, count: used + 1 };
}
