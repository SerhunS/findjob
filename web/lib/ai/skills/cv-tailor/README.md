# cv-tailor

**Amaç:** kişinin gerçeklerini bir ilana uyarlar. Şablon dışında her şey değişebilir: başlık satırı, özet, madde metni ve sırası, teknoloji sırası, beceri grubu/öğe sırası, hangi deneyim/projenin önce geleceği. Kaynakta olmayan hiçbir bilgi eklenmez (HANDOFF §7). Uyarlama yalnız `job_cv`de yaşar; gerçekler (kullanıcının "Var" dediği beceriler hariç) değişmez.

- **Girdi (`TailorInput`):** ilan başlığı, gerekli/tercih beceri kimlikleri (puanlayıcıdaki `target.required/preferred`), ilan analizinden şart etiketleri ve sorumluluklar (`job_analysis`; yoksa `rulesAnalysis`), kişide olup ilanın istediği beceri adları, mevcut başlık satırı ve özet, gerçekler (iletişim ve bağlantı hariç) kimlikleriyle. Onaylı beceriler ilgili kaydın `tech` listesine eklenmiş gelir.
- **Çıktı (`TailorOutput`):** `facts[]` (kayıt kimliği başına `bullets: {from, text}[]` yeni sırayla, her biri özgün maddenin dizinine bağlı; `tech[]`; beceri grubunda `items[]`), `summary?`, `headline?`.
- **Dayalılık (`validateTailor`):**
  - Madde madde: yeniden yazılan madde yalnız **kendi kaydının** metinlerine dayanır; metindeki her beceri (`lib/skills`), sayı ve cümle ortasındaki büyük harfli özel ad kaynak kayıtta geçmeli; içerik sözcüklerinin ≥ %70'i kaynakta olmalı ("using/with" gibi bağlaçlar sayılmaz); uzunluk ≤ 300 ve özgünün iki katı/+80'i. Geçmeyen madde tek tek özgün metnine döner, kardeş maddeler etkilenmez. Başka kayıttaki beceri (ör. proje A'daki Kafka, deneyim B'nin maddesinde) geçmez.
  - Madde silinemez/tekrarlanamaz (modelin atladığı madde özgün sırayla sona eklenir); geçersiz `from` atılır.
  - `tech`/`items`: yalnız yeniden sıralama; bilinmeyen öğe atılır, eksik öğe sona eklenir.
  - Özet: `validateSummary` (beceri, sayı, özel ad gerçeklerde olmalı, ≤ 600). Başlık satırı: aynı kurallar + ≥ %70 sözcük, ≤ 90 karakter.
  - Modelin hiç sözünü etmediği kayıtlar kural sıralamasını alır; hiç değişiklik kalmazsa çıktı reddedilir (fallback).
- **Fallback (`fallback`):** metin değişmez. Her kaydın maddeleri, `tech`'i ve beceri öğeleri ilana ilgiye göre (`lib/cv-tailor` `textRelevance`: gerekli ×2, tercih ×1, kararlı sıralama) dizilir; özet/başlık aynı. Kayıtlar arası sıra çağıranda `tailorOrder` ile yapılır.
- **Fixture (AI_FIXTURES=1):** ilanla ilgili, kayıtta zaten listelenen bir teknolojiyi madde sonuna ", using X" diye ekler ve o maddeyi öne alır; özete "Hands-on experience with …" ekler. Çıktısı doğrulamadan geçirilip kural sıralamasıyla tamamlanır.
- **Kota:** çağıranın işi (`lib/job-cv.ts`): bir uyarlama = 1 AI işlemi (`lib/ai-quota.ts`). Yalnız kullanıcı "yapay zekâ ile uyarla" dediyse, AI açıksa ve hak varsa model çalışır; aksi halde fallback (hak düşmez).
- **Önizleme işaretleri (`CvMarks`):** `add` (onaylı beceri adları), `up` (öne alınan kayıtlar), `summary`, `text` (yeniden yazılan madde ve başlık satırı); önizleme hepsini yeşil vurgular.
- **Değerlendirme:** `npm run test:unit` (`index.test.ts`: uydurma beceri/sayı/şirket/başka kayıttan beceri madde bazında reddi, geçerli yeniden yazım, fallback sırası, fixture; `lib/cv-tailor.test.ts`; `lib/job-cv.test.ts` TEST_DATABASE_URL ile: gerçekler değişmez, kota 1); e2e `e2e/ilana-cv.spec.ts`. İstem (`prompt.ts`) ya da şema değişirse `VERSION` artırılır.
