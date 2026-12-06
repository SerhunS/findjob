/** Kaynak adı -> kartta gösterilen etiket. "linkedin:jsearch" / "linkedin:apify" -> "LinkedIn"; diğerleri ":" öncesi. */
export function sourceLabel(source: string): string {
  const t = source.split(":")[0];
  return t === "linkedin" ? "LinkedIn" : t;
}
