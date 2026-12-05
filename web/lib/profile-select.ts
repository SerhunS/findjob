import { ALL_ENGINEERING, MAX_FIELDS, SENIORITY_IDS, canUseAllEngineering } from "./taxonomy";

const byOrder = (xs: string[]) => [...xs].sort((a, b) => SENIORITY_IDS.indexOf(a as never) - SENIORITY_IDS.indexOf(b as never));

/** Seviye aç/kapa. Stajyer kalkarsa "Tüm mühendislik alanları" geçersiz olur ve temizlenir. */
export function toggleSeniority(seniority: string[], fields: string[], id: string) {
  const next = byOrder(seniority.includes(id) ? seniority.filter((s) => s !== id) : [...seniority, id]);
  return { seniority: next, fields: fields.includes(ALL_ENGINEERING) && !canUseAllEngineering(next) ? [] : fields };
}

/** Alan aç/kapa: en fazla 5; "Tüm mühendislik" yalnız Stajyer ile ve tek başına seçilir. */
export function toggleField(fields: string[], seniority: string[], id: string): string[] {
  if (id === ALL_ENGINEERING) {
    if (fields.includes(id)) return [];
    return canUseAllEngineering(seniority) ? [id] : fields;
  }
  if (fields.includes(id)) return fields.filter((f) => f !== id);
  if (fields.includes(ALL_ENGINEERING)) return [id];
  return fields.length < MAX_FIELDS ? [...fields, id] : fields;
}

/** Konum/dil etiketleri: kırp, boşları at, büyük-küçük harfe bakmadan tekilleştir, sınırla. */
export function cleanTags(values: string[], max = 20, maxLen = 60): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = raw.trim().replace(/\s+/g, " ").slice(0, maxLen);
    const k = v.toLocaleLowerCase("tr");
    if (!v || seen.has(k)) continue;
    seen.add(k);
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}
