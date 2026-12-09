# seniority

**Amaç:** kurallarla (başlık, yıl, alan) çözülemeyen ilanların kıdem seviyesini belirler.

- **Girdi:** `AiJob[]` (`{id,title,description,companyName}`), en çok 10 ilan/istek; açıklama 2.500 karaktere kırpılır.
- **Çıktı:** `AiResult[]` (`{id, seniority, confidence 0..1, reason}`).
- **Dayalılık:** yalnız girdideki kimlikler, izinli seviyeler (`SENIORITY_IDS` + `unknown`), 0..1 güven; tekrar atılır; açıklamasız (yalnız başlık) ilanda güven en çok 0,7.
- **Fallback:** yok (`null`) = istek/ayrıştırma hatası, ilan sonra yeniden denenir; `[]` = geçerli ama sonuçsuz. Yazma eşiği (güven ≥ 0,7, `unknown` yazılmaz) ve günlük sınır/30 gün önbelleği `lib/seniority-ai.ts` içinde, DB ile.
- **Değerlendirme:** `npm run test:unit (lib/ai/skills/seniority ve lib/seniority-ai.test.ts)`; doğruluk için elle etiketli örnek ölçümü PLAN'da bekliyor. İstem değişirse `VERSION` artırılır.
