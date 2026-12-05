# FindJob – Web v3 (ponytail planı)

Hedef: Davetle girilen, ücretsiz, en fazla 10 kişilik iş arama sitesi. İlanları bulur, rol bazlı CV ve ilana özel paket üretir, firmaları doğrular.

## Çalışma kuralları

- **/startup:** Orkestratör Opus planlar, kontrol eder, birleştirir. Kod yazan işçiler Sonnet medium. Basit tarama işleri Haiku low. Opus işçi yalnızca kullanıcı onayıyla açılır. Başarısız iş kullanıcı onayı olmadan yeniden başlatılmaz.
- **/ponytail:** En küçük tam değişiklik yapılır. Var olan kod ve platform özelliği kullanılır. Yeni bağımlılık eklenmez. Mantık değişikliği testsiz kalmaz. Kısayollar `shortcut:` yorumuyla işaretlenir.
- **napkin:** Tekrar eden hatalar ve düzeltmeler repoda `.claude/napkin.md`'ye yazılır.

## Kapsam kesintisi (ponytail)

| Şimdi (MVP) | Sonra (gerekirse) |
|---|---|
| kariyer.net + 3 ATS (Greenhouse, Lever, Ashby) + Remotive | Adzuna, Jooble, HN, diğer remote siteler |
| Kural tabanlı puan | Embedding / semantik puan (F2) |
| Yapay zekâ yok; kural tabanlı CV seçimi | Cloudflare Workers AI ile yeniden ifade (rıza anahtarıyla) |
| İlansız firma: yalnız ilanı görülen firmalar + Celal'in eski listesi | ATS dizini, Wikidata, teknoparklar |
| Mail: kullanıcının kendi penceresinde hazır mail | Sunucudan gönderim |
| OmniRoute yok | AI katmanı gelince değerlendirilir |

## Görevler

| ID | Görev | İşçi | Bitti kriteri | Durum |
|---|---|---|---|---|
| F0-1 | kariyer.net + kaynakların Actions'tan erişim testi | sonnet/medium | Kesin hüküm | bitti |
| F0-3 | Web iskeleti: tema, menü, davetle kayıt, admin | sonnet/medium | 19/19 test | bitti |
| F0-4 | Yeşil tema | orkestratör | Kontrast + test | bitti |
| F0-6 | Tek seferlik /kurulum ile ilk admin | sonnet/medium | Test + push | bitti |
| F0-7 | İlk yayın: Neon (Frankfurt) ✓ + Vercel projesi + ortam değişkenleri + migration | orkestratör | Canlı URL açılıyor, Serhun admin | bitti |
| F1-1 | Şema v1: ilan, firma, kanıt, oy, profil (alan + seviye), gerçekler, rol CV, başvuru, tarama kotası + taksonomi + seviye tespiti | sonnet/medium | Migration + test | sürüyor |
| F1-2 | Toplama: Actions gece işi (kariyer.net + ATS + Remotive) → Neon | sonnet/medium | Gece koşusu yazıyor, tekrar yok | bekliyor |
| F1-3 | Onboarding + profil + gerçekler + rol seçimi (≤5 rol) | sonnet/medium | Adımlar kaydediliyor | bekliyor |
| F1-4 | Rol bazlı CV (PDF+Word) + ilana özel paket | sonnet/medium | 3 rol → 3 CV, yalnız gerçeklerden | bekliyor |
| F1-5 | İlanlar sayfası: puanlı kartlar, "paketi hazırla", "başvurdum" | sonnet/medium | Gerçek veriyle çalışıyor | bekliyor |
| F1-6 | Firmalar + doğrulama (✓/✗ kuralları) + temas | sonnet/medium | Kurallar testli | bekliyor |
| F1-7 | Benim için tara (günde 1) + Celal verisinin taşınması | sonnet/medium | Kota + veri görünüyor | bekliyor |
| F1-8 | Denetim: ponytail-review + web-design-guidelines | sonnet/medium | Kritik bulgu yok | bekliyor |

## Alan ve seviye (5 Aralık kararı)

- Seviye çoklu seçilir: Stajyer, Yeni mezun, Junior (0–2 yıl), Mid (2–5 yıl), Senior (5+ yıl).
- Alan: bilgisayar/yazılım dalları, en fazla 5; her alan ayrı CV.
- "Tüm mühendislik alanları" yalnız seviyede Stajyer seçiliyse seçilebilir. O kullanıcıya tek genel CV üretilir, staj ilanları tüm mühendislik dallarından gelir.
- Her ilana seviye kural tabanlı atanır (başlık + metin). Bulunamazsa "belirsiz" olur ve herkese gösterilir.

Kararlar: research/D1, D2, D3 ve LOG.md.
