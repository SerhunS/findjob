# Yapay zekâ skill standardı

Her yapay zekâ işi bir **skill**: tek tip tanım (`web/lib/ai/skill.ts`) + tek çalıştırıcı `runSkill`. Sağlayıcı/istemci: `lib/ai.ts` (OpenAI uyumlu; sıra `AI_BASE_URL` (Groq) → 429/5xx/ağ hatasında Cloudflare Workers AI; ikisi de yoksa kapalı).

## Kurallar
1. Model çıktısı güvenilmez: her zaman `parse` (şema) + `validate` (kaynağa dayalılık) geçer.
2. Kaynakta olmayan hiçbir şey kullanıcıya ya da CV'ye ulaşmaz (HANDOFF §7 "CV'ye uydurma bilgi girmez"). Şüphede at.
3. Fallback zorunlu: AI kapalı, hata, zaman aşımı, parse/validate başarısız → kural tabanlı yol (ya da bilinçli `null`, çağıran kurala düşer).
4. İstem veya şema değişince `version` artırılır; skill'in testleri (ve varsa eval) çalıştırılır.
5. Kota çağıranın işidir (`lib/ai-quota.ts`): bir kullanıcı eylemi = 1 AI işlemi, içeride birkaç çağrı olsa da. `runSkill` kotaya dokunmaz.
6. Kişisel veri (CV) içeren skill `maskPii: true` taşır: e-posta, telefon, TCKN, profil adresi modele gitmeden gizlenir (`lib/ai/pii.ts`), çıktıda geri açılır. CV yalnız girdiyi eğitimde kullanmayan sağlayıcılara gider (Groq, Cloudflare Workers AI); Gemini/Mistral ücretsiz katmanına gitmez.
7. Testte ağ yok: `fixture` (AI_FIXTURES=1) ya da enjekte `chat`.

## Düzen
```
web/lib/ai/skill.ts              tipler, runSkill, önbellek arayüzü (memoryCache)
web/lib/ai/skills/<ad>/index.ts  tanım (Skill) + doğrulama
                      prompt.ts  sürümlü istem
                      README.md  amaç, girdi, çıktı, dayalılık, fallback, nasıl değerlendirilir
                      *.test.ts
```
Eski yollar (`lib/cv-ai.ts`, `lib/seniority-ai.ts`) ince yeniden dışa aktarım/uyum katmanıdır.

## Çalıştırıcı
`runSkill(skill, input, opts?) → { output, source: "ai"|"fallback"|"fixture", ms, cached? }`. Sıra: fixture → önbellek → erişilebilirlik → `aiChat` → parse → validate; hepsi hata verirse `fallback`. Asla fırlatmaz. Önbellek anahtarı = hash(ad + sürüm + girdi); yalnız doğrulanmış AI çıktısı yazılır. Bellek önbelleği hazır; DB tabanlı sürüm sonra.

## Yeni skill kontrol listesi
- [ ] `lib/ai/skills/<ad>/` klasörü: index.ts, prompt.ts, README.md, test
- [ ] `validate` uydurmayı eler; testte uydurma örnekleri var
- [ ] `fallback` yazıldı (ya da neden `null` olduğu README'de)
- [ ] `settings` (temperature, json, timeoutMs, maxInputChars) bilinçli seçildi
- [ ] Çağıranda kota (`ai-quota`) ve "AI kapalı" yolu var; arayüz metni Türkçe
- [ ] `fixture` gerekiyorsa e2e için eklendi
- [ ] Bu dosyadaki listeye eklendi

## Skill listesi
| Skill | Durum |
|---|---|
| cv-extract (CV metni → gerçekler) | bitti |
| seniority (ilan kıdemi) | bitti |
| job-analysis (ilan → alıntılı gereksinimler; `job_analysis` tablosu, gece kural + YZ) | bitti |
| cv-tailor (ilana uyarlama: madde/özet/başlık yeniden yazma + madde, teknoloji, beceri sırası; `lib/job-cv.ts` kullanır) | bitti |
| ai-titles (`collect/ai-titles.ts`) | planlı |
