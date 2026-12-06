// Puan ağırlıkları tek yerde. Gece çalışacak bir Python işi bunları öğrenip `score_weights` tablosuna yazacak (genel satır + isteğe bağlı kullanıcı satırı).
export type Weights = {
  skills: number;
  role: number;
  experience: number;
  text: number;
  conditions: number;
  freshness: number;
  /** Gerekli beceri, tercih edilen beceriye göre kaç kat sayılır. */
  requiredBoost: number;
  /** İlan tazeliği yarı ömrü (gün). */
  halfLifeDays: number;
};

export const DEFAULT_WEIGHTS: Readonly<Weights> = { skills: 35, role: 15, experience: 15, text: 15, conditions: 10, freshness: 10, requiredBoost: 2, halfLifeDays: 14 };

const KEYS = Object.keys(DEFAULT_WEIGHTS) as (keyof Weights)[];
export const COMPONENT_KEYS = ["skills", "role", "experience", "text", "conditions", "freshness"] as const;

/** Ham jsonb -> Weights. Geçersiz/eksik/negatif alanlar varsayılana düşer; bileşen ağırlıklarının toplamı sıfırsa tümü varsayılan olur. */
export function parseWeights(raw: unknown, base: Weights = DEFAULT_WEIGHTS): Weights {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const w = { ...base };
  for (const k of KEYS) {
    const v = o[k];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1000) w[k] = v;
  }
  if (w.halfLifeDays <= 0) w.halfLifeDays = base.halfLifeDays;
  return COMPONENT_KEYS.reduce((s, k) => s + w[k], 0) > 0 ? w : { ...DEFAULT_WEIGHTS };
}
