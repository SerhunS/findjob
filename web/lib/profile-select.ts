import { ALL_ENGINEERING, MAX_FIELDS, SENIORITY_IDS } from "./taxonomy";

const byOrder = (xs: string[]) => [...xs].sort((a, b) => SENIORITY_IDS.indexOf(a as never) - SENIORITY_IDS.indexOf(b as never));

/** Seviye aç/kapa. Alan seçimi seviyeden bağımsızdır. */
export function toggleSeniority(seniority: string[], fields: string[], id: string) {
  return { seniority: byOrder(seniority.includes(id) ? seniority.filter((s) => s !== id) : [...seniority, id]), fields };
}

/** Alan aç/kapa: en fazla 5; "Tüm mühendislik" her seviyede, tek başına seçilir. */
export function toggleField(fields: string[], id: string): string[] {
  if (id === ALL_ENGINEERING) {
    return fields.includes(id) ? [] : [id];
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
