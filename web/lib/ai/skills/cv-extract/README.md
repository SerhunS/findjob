# cv-extract

**Amaç:** yapılandırılmamış özgeçmiş metnini (PDF/yapıştırma) gerçeklere (`Draft[]`: deneyim, eğitim, beceri, dil, bağlantı…) çevirir.

- **Girdi:** `string` (özgeçmiş metni; en çok 12.000 karakter alınır).
- **Çıktı:** `Draft[]` (`lib/cv-extract.ts` tipi), her biri `parseFact` şemasından geçmiş.
- **Dayalılık (uydurma yok):** anahtar metin alanları (şirket, ünvan…) kaynakta geçmeli, yoksa öğe atılır; beceri/dil listelerinde kaynakta olmayan eleman atılır; URL kaynakta geçmeli; serbest metinde sözcüklerin ≥%70'i kaynakta olmalı; ay biçimi YYYY-AA değilse boşaltılır. En çok 60 öğe.
- **Fallback:** yok (`null`). Çağıran (`components/profile/cv-import`, `profil/actions`) kural tabanlı `lib/cv-extract.ts`'e düşer. Boş sonuç da `null` sayılır.
- **Kota:** çağıranın işi (`lib/ai-quota.ts`).
- **Değerlendirme:** `npm run test:unit (lib/ai/skills/cv-extract ve lib/cv-ai.test.ts)` (doğrulama testleri); e2e `e2e/cv-aktar.spec.ts`. İstem (`prompt.ts`) değişirse `VERSION` artırılır.
