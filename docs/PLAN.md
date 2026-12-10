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
| Kural tabanlı ayıklama + OmniRoute üzerinden ücretsiz modeller | Daha güçlü modeller, embedding |
| İlansız firma: yalnız ilanı görülen firmalar + Celal'in eski listesi | ATS dizini, Wikidata, teknoparklar |
| Mail: kullanıcının kendi penceresinde hazır mail | Sunucudan gönderim |
| OmniRoute ayrı bir ücretsiz sunucuda (F1-12) | Kendi sunucumuz |

## Görevler

| ID | Görev | İşçi | Bitti kriteri | Durum |
|---|---|---|---|---|
| F0-1 | kariyer.net + kaynakların Actions'tan erişim testi | sonnet/medium | Kesin hüküm | bitti |
| F0-3 | Web iskeleti: tema, menü, davetle kayıt, admin | sonnet/medium | 19/19 test | bitti |
| F0-4 | Yeşil tema | orkestratör | Kontrast + test | bitti |
| F0-6 | Tek seferlik /kurulum ile ilk admin | sonnet/medium | Test + push | bitti |
| F0-7 | İlk yayın: Neon (Frankfurt) ✓ + Vercel projesi + ortam değişkenleri + migration | orkestratör | Canlı URL açılıyor, Serhun admin | bitti |
| F1-1 | Şema v1: ilan, firma, kanıt, oy, profil (alan + seviye), gerçekler, rol CV, başvuru, tarama kotası + taksonomi + seviye tespiti | sonnet/medium | Migration + test | bitti |
| F1-2 | Toplama: Actions gece işi (kariyer.net + ATS + Remotive) → Neon | sonnet/medium | Gece koşusu yazıyor, tekrar yok | bitti (G1–G10) |
| F1-3 | Onboarding + profil + gerçekler + rol seçimi (≤5 rol) | sonnet/medium | Adımlar kaydediliyor | bitti (G1–G10) |
| F1-4 | Rol bazlı CV (PDF+Word) + ilana özel paket | sonnet/medium | 3 rol → 3 CV, yalnız gerçeklerden | bitti (G1–G10) |
| F1-5 | İlanlar sayfası: puanlı kartlar, "paketi hazırla", "başvurdum" | sonnet/medium | Gerçek veriyle çalışıyor | bitti (G1–G10) |
| F1-6 | Firmalar + doğrulama (✓/✗ kuralları) + temas | sonnet/medium | Kurallar testli | bitti (G1–G10) |
| F1-7 | Benim için tara (günde 1) + Celal verisinin taşınması | sonnet/medium | Kota + veri görünüyor | bitti (G1–G10) |
| F1-9 | İlan taraması Vercel'de: günlük cron + admin "Şimdi tara" (GitHub gizli ayarı gerekmez) | sonnet/medium | Canlıda ilan geliyor | yayında; ilk tarama bekleniyor |
| F1-10 | Konum önerileri: 81 il + dünya şehirleri ("mani" → "Manisa, Turkey") | sonnet/medium | Klavye + fare testli | bitti |
| F1-11 | Özgeçmişten doldurma: PDF/Word/metin → önizleme → seçilenleri ekle; kural tabanlı + isteğe bağlı yapay zekâ | sonnet/medium | Uydurma madde yok, testli | bitti (yapay zekâ OmniRoute bağlanınca) |
| F1-12 | OmniRoute: ücretsiz bir sunucuya kur, API anahtarıyla koru, siteye AI_BASE_URL / AI_API_KEY olarak bağla | orkestratör + kullanıcı | Site OmniRoute'tan yanıt alıyor | vazgeçildi: doğrudan Groq kullanılıyor |
| F1-13 | Yeni ana sayfa (CodeRabbit tarzı), logo ana sayfaya gider, renk oranı %3 yeşil / %50 siyah / %47 beyaz | sonnet/medium | Ekran görüntüleri + testler | bitti |
| G1 | Başvuru belgeleri (CV PDF/Word + kısa mail), "Nasıl başvurulur", İlgilendiklerim, Belgeler, 4 sekmeli menü | sonnet/medium | 10 e2e | bitti |
| G2 | Tek tıkla doğrulama (ilan açık mı, site, kariyer sayfası, e-posta, başvuru yöntemi) + ortak oylar | sonnet/medium | 4 e2e | bitti |
| G3 | Açıklama tamamlama, teknik olmayan eleme, JSearch + Apify (LinkedIn), ilan ekle | sonnet/medium | e2e + birim | bitti; anahtarlar bekleniyor |
| G4 | Yeşil birincil düğmeler, 80/17/3 oranı, tüm yüzeylerde tema geçişi, sabit renk denetimi | sonnet/medium | tema e2e | bitti |
| G5 | CV ayıklayıcı: satır kırılması, konum, proje/teknoloji, beceri bölümü | sonnet/medium | birim | bitti |
| G6 | Tüm mühendislik herkese açık, GPA, dolu bölüm göstergesi, mobil CV aktarma, yapay zekâ günlük 5 sınırı | sonnet/medium | e2e | bitti |
| F1-12 | OmniRoute barınağı (S16: önce Groq, sonra Oracle önerildi) | kullanıcı | — | vazgeçildi: doğrudan Groq kullanılıyor |
| F1-8 | Denetim: ponytail-review + web-design-guidelines | sonnet/medium | Kritik bulgu yok | bitti (denetimler dalgalar içinde yapıldı) |

## Alan ve seviye (5 Aralık kararı)

- Seviye çoklu seçilir: Stajyer, Yeni mezun, Junior (0–2 yıl), Mid (2–5 yıl), Senior (5+ yıl).
- Alan: bilgisayar/yazılım dalları, en fazla 5; her alan ayrı CV.
- Meslek → alan modeli (8 Ara kararı): profilde önce meslek seçilir (`profile.profession`, şimdilik tek: `computer_software` "Bilgisayar ve Yazılım Mühendisliği"; `lib/taxonomy.ts` PROFESSIONS, her alan tek mesleğe ait; ileride ESCO/ISCO-08 tabanlı eklenecek). "Tüm alanlar (meslek)" (kimlik `all_engineering`, `expandFields` ile mesleğin tüm alanlarına açılır) o mesleğin 12 alanının hepsidir, tüm mühendislik dalları değil. Meslek dışı ilanlar (gıda, makine, elektrik-elektronik...) İlanlar, Firmalar, firma detayı ve kayıtlı puan kümesinde hiç görünmez: ilanın alanı mesleğin alanlarıyla kesişmeli ve ilan analizi `isSoftware=false` dememeli (toplayıcı yine saklar). Başlık kuralı `lib/fields.ts isNonSoftwareEngineering`. Eski ilanların alanları için `npm run db:refield`. Tek genel CV üretilir.
- Her ilana seviye kural tabanlı atanır: başlık > yıl (başlık/alan/açıklama) > kariyer.net "Pozisyon Seviyesi" etiketi > açıklama (V2; kaynak `seniority_source`, güven `seniority_confidence`). Yıl etiketle çelişirse yıl kazanır. Bulunamazsa "belirsiz" olur; yeni/tümü listesinde varsayılan gizlidir (K11), `belirsiz=1` ile gelir. Eksik kariyer.net detayları gece taramasında (belirsizler önce) ve `npm run backfill:details` ile tamamlanır; açık ilanlar her gece canlılık denetiminden geçer (`lib/liveness.ts`).

## Yapay zekâ (5 Aralık kararı)

- Yapay zekâ projede kullanılır. (9–10 Ara güncellemesi: CV/kişisel veri yalnız eğitimde kullanmayan sağlayıcılara gider — Groq, yedek Cloudflare Workers AI — ve e-posta/telefon gizlenir; Gemini/Mistral ücretsiz katmanı yalnız herkese açık ilan verisi içindir.)
- Tek giriş noktası **OmniRoute**: ücretsiz sağlayıcıları tek adresten, otomatik yedeklemeyle kullanır. Site ona OpenAI uyumlu istemciyle bağlanır (AI_BASE_URL, AI_API_KEY, AI_MODEL=auto). Aynı ayarla Cloudflare veya Groq da takılabilir.
- OmniRoute Vercel'de çalışmaz (sürekli açık sunucu + SQLite ister). Barınak seçenekleri F1-12'de: Hugging Face Spaces (Docker, ücretsiz, uykuya geçer), Render ücretsiz (uykuya geçer, disk yok), Serhun'un bilgisayarı + Cloudflare Tunnel (bilgisayar açıkken çalışır), Railway (yalnız deneme süresi ücretsiz).
- Herkese açık uçta API anahtarı zorunlu (REQUIRE_API_KEY).
- CV ayıklamada yapay zekâ kutusu varsayılan açık; kişi kapatabilir. KVKK metnine "metin ücretsiz yapay zekâ sağlayıcılarına gönderilir" satırı eklenir.
- Yapay zekâ çıktısı her zaman denetlenir: kaynak metinde geçmeyen madde atılır; hata/zaman aşımında kural tabanlı ayıklamaya düşer. Hiçbir şey önizlemesiz kaydedilmez.
- Sonraki kullanımlar: ilan alan/seviye sınıflandırması (gece taramasında), ilana göre CV vurgu seçimi, ön yazı taslağı.

Kararlar: research/D1, D2, D3 ve LOG.md.


## v5 uygulama (6 Aralık) — ürün planı: https://claude.ai/artifact/MofsZuGx7KnRSPZXn7eTha

Tempo: günde 4 saat, haftada 7 gün. Sıra: Faz 1 + Faz 2 paralel → Faz 3 → Faz 4.

| ID | Görev | Mod | Bağımlı | İşçi modeli | Bitti kriteri | Durum |
|----|-------|-----|---------|-------------|---------------|-------|
| V1 | Konum: şehir/ülke kodu, çok şehirli ilan, uzaktan "Türkiye'den başvurulabilir", filtre yalnız kodla (K15, K18) | dalga 1 | - | sonnet/medium — net tarifli veri işi | 300 konum testinde ≥%98; İzmir filtresi yalnız İzmir | bitti (6 Ara) |
| V2 | Seviye çözme adım 1–2 + etiket/yıl çelişkisi + kapanan ilan kontrolü (K11, K19) | dalga 1 | - | sonnet/high — çok kaynaklı ayrıştırma, hata maliyeti yüksek | testler; belirsiz oranı raporlanır | bitti (6 Ara) |
| V3 | Firma adı düzeltme, konum metni kısaltma, tekrar birleştirme (Faz 1 #4,6,7) | dalga 1 | - | sonnet/medium — kurallı metin işi | testler; "TEMSER ÇELİK … LTD.ŞTİ." → "Temser Çelik" | bitti (6 Ara) |
| V4 | Puanlama v2 çekirdeği + eşleşme raporu verisi (Faz 2) | dalga 1 | - | sonnet/high — algoritma | ≥40 birim testi; deneyim 1,5/3 → 7/10 | bitti (6 Ara) |
| V5 | Meslek sınıflandırması (K10) + seçim kutusu | dalga 2 | V1–V4 | sonnet/high — şema + taksonomi | — | bekliyor |
| V6 | Python öğrenen ağırlıklar + seviye sınıflandırıcı (K3, K11 adım 3) | dalga 2 | V2, V4 | sonnet/medium | — | bekliyor |
| V7 | Faz 3 ekranları (panel, kart, filtreler, gerçekler editörü, ayarlar, admin) | dalga 3 | V1–V6 | sonnet/medium ×n | — | kısmen: G2 gerçekler editörü, G4 tema/başlıklar, A admin Sağlık bitti; panel, TR/EN, ön yazı, Ayarlar→Bağlantılar bekliyor |
| V8 | Faz 4 tarayıcı eklentisi | dalga 4 | V7 | sonnet/high | — | bekliyor |

## Seviye belirsizliği (S) — onaylanan: 1, 2, 5 (3, 4, 6 kullanılmayacak)
| ID | Görev | İşçi modeli | Bitti kriteri | Durum |
|----|-------|-------------|---------------|-------|
| S1 | kariyer.net ilan sayfasında "Pozisyon Seviyesi"/"Deneyim" yerini gerçek sayfada doğrula, ayrıştırıcıyı düzelt | orkestratör (tarayıcı) + haiku/low — tek dosya düzeltme | gerçek sayfa örneğiyle birim testi geçer | bitti (6 Ara, gerçek sayfada doğrulandı) |
| S2 | 1.566 kariyer.net ilanının ayrıntısını GitHub Actions'ta nazikçe çek, seviyeyi yeniden hesapla | sonnet/medium — iş akışı + betik | belirsiz oranı ölçülür ve düşer | bitti (6 Ara, belirsiz %63 → %15) |
| S5 | Kalan belirsizleri Groq'a sor, günlük sınırlı, kaynak 'ai' | sonnet/medium — kota + önbellek | kalan belirsiz < %5, günlük sınır testli | bitti (6 Ara, gece taramasında günde ≤300) |
| — | Doğruluk ölçümü: her kaynaktan 50 örnek elle etiket, < %90 kaynak yazılmaz | orkestratör | rapor | bekliyor |


## 6 Aralık ek işler (bitti, canlıda)
| ID | Görev | Durum |
|----|-------|-------|
| V9 | Üyelik planları (ana sayfa penceresi, /uyelik), .edu.tr öğrenci doğrulaması, sabit üst çubuk | bitti |
| — | Admin rol verme, üye sınırı 20 | bitti |
| G1 | Eşleşme raporu gerçek ilanlarda (bölüm ayırıcı, teknoloji/kavram) — kesinlik %97 | bitti |
| G2 | Gerçekler: canlı CV önizleme, sürükle-bırak sıra | bitti |
| G3 | Genel CV + ilana özel CV (beceri onayı, vurgu, puan farkı) | bitti |
| G4 | Büyük/yeşil başlıklar, yeşil bağlantılar, açık tema | bitti |
| L | LinkedIn: JSearch /search-v2, Apify asenkron, kota, LinkedIn etiketi | bitti (8 Ara: 263 LinkedIn ilanı) |
| A | Admin Sağlık sayfası, doğruluk örneklemi, açıklamalar | bitti |

Açık sorunlar: docs/SORUNLAR.md. Devir: docs/HANDOFF.md.