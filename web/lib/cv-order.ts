// Genel CV sırası: bölüm sırası (profile.cv_section_order) + bölüm içi kayıt sırası (fact.sort).
// Anahtarlar gerçek türlerdir; "contact" üst blok, "link" iletişim satırında olduğundan bölüm değildir.
export const CV_SECTIONS = ["summary", "experience", "skill", "certificate", "project", "education", "language"] as const;
export type SectionKey = (typeof CV_SECTIONS)[number];

/** Çoğul bölüm adları (arayüz). */
export const SECTION_LABEL: Record<SectionKey, string> = { summary: "Özet", experience: "Deneyim", skill: "Beceriler", certificate: "Sertifikalar", project: "Projeler", education: "Eğitim", language: "Diller" };

/** Bilinmeyen/yinelenen anahtarlar atılır, eksikler şablon sırasıyla sona eklenir. Boş/null = şablon sırası. */
export function normalizeSectionOrder(order?: readonly string[] | null): SectionKey[] {
  const known = (order ?? []).filter((k, i, a): k is SectionKey => (CV_SECTIONS as readonly string[]).includes(k) && a.indexOf(k) === i);
  return [...known, ...CV_SECTIONS.filter((k) => !known.includes(k))];
}

/** itemOrder (kayıt kimlikleri) varsa o sırayla, olmayanlar mevcut sırasıyla sona; kararlı sıralama. */
export function orderItems<T extends { id?: string }>(items: T[], itemOrder?: readonly string[] | null): T[] {
  if (!itemOrder?.length) return items;
  const rank = (x: T) => {
    const i = x.id ? itemOrder.indexOf(x.id) : -1;
    return i < 0 ? Infinity : i;
  };
  return items.map((x, i) => ({ x, i })).sort((p, q) => (rank(p.x) === rank(q.x) ? p.i - q.i : rank(p.x) < rank(q.x) ? -1 : 1)).map((p) => p.x);
}

/** `id`yi `targetId`nin yerine taşır (aşağı taşıyorsa hedefin altına, yukarıysa üstüne). Geçersizse aynı liste. */
export function moveTo<T>(list: readonly T[], id: T, targetId: T): T[] {
  const to = list.indexOf(targetId);
  if (to < 0 || !list.includes(id) || id === targetId) return [...list];
  const next = list.filter((x) => x !== id);
  next.splice(to, 0, id);
  return next;
}
