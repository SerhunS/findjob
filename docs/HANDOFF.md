# FindJob — devir notu (8 Aralık 2026)

Bu dosya projeyi yeni bir Claude oturumunda (Claude Code / claude.ai) kaldığı yerden sürdürmek için gereken her şeyi toplar. Önce bunu, sonra `docs/PLAN.md`, `docs/SORUNLAR.md` ve `docs/LOG.md`'yi oku.

> Repo herkese açık. Bu dosyada ve repoda **hiçbir anahtar/şifre yok**; yalnız adları ve nerede durdukları yazılı.

## 1. Ürün

- **Ne:** İş arama sitesi. İlanları birçok kaynaktan toplar, kişinin profiline göre puanlar (eşleşme raporu), ilana özel CV ve başvuru maili hazırlar, firmalara genel başvuru ve takip sağlar.
- **Kimin için:** Celal Serhun Sarıtaş için yapıldı; şu an arkadaş çevresi kullanıyor (en çok 20 üye). İleride satış hedefi: ~10.000 kullanıcı, tüm meslekler.
- **Canlı adres:** https://findjob-tau.vercel.app
- **Admin:** celalserhunsaritas@hotmail.com (rolü admin). Şifreler kimsede görünmez; unutulan şifre için admin panelinden yenileme linki üretilir (`npm run reset:link` da var).

## 2. Hesaplar ve altyapı

| Ne | Nerede | Not |
|---|---|---|
| Kod | GitHub `SerhunS/findjob`, dal `main` | `main`'e push = canlıya çıkış |
| Barındırma | Vercel, takım `beyser` (team_2qyOrXnvBnfcIbAn0DZA04lS), proje `findjob` (prj_PGvKNAdBiwNZ2S1HkGo5WVfBiAKc), bölge fra1 | **Hobby plan: ticari kullanım yasak**, cron günde 1, fonksiyon en çok 300 sn |
| Veritabanı | Neon, proje `findjob` (jolly-hat-19500694), dal `main`, veritabanı `findjob`, Frankfurt, Free plan | İki adres: havuzlu (`-pooler`, site için) ve doğrudan (toplu işler/migration için) |
| Yapay zekâ | Groq, OpenAI uyumlu (`openai/gpt-oss-120b`) | Kullanıcı başına günde 5 işlem (`lib/ai-quota.ts`) |
| LinkedIn verisi | RapidAPI JSearch + Apify LinkedIn Jobs aktörü | Ücretsiz kotalar küçük; kota DB'de sayılır |

### Ortam değişkenleri (adlar)

- **Vercel (production):** `DATABASE_URL` (havuzlu), `DATABASE_URL_UNPOOLED`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `SETUP_TOKEN`, `CRON_SECRET`, `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`, `RAPIDAPI_KEY`, `APIFY_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_AI_TOKEN` (Groq 429/5xx verince Workers AI yedeği; isteğe bağlı `CLOUDFLARE_AI_MODEL`, vars. `@cf/openai/gpt-oss-120b`), `MAIL_ENC_KEY` (kullanılmıyor, Gmail özelliği kaldırıldı). Gizli türdekiler Vercel'de geri okunamaz; değiştirmek için yeniden yazılır.
- **GitHub Actions secrets:** `DATABASE_URL` (**doğrudan adres, `-pooler`'sız**), `RAPIDAPI_KEY`, `APIFY_TOKEN`; isteğe bağlı `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`.
- **İsteğe bağlı:** `RESEND_API_KEY`, `MAIL_FROM` (öğrenci doğrulama maili; yoksa "yapılandırma eksik" der), `AI_SENIORITY_DAILY` (vars. 300), `AI_ANALYSIS_DAILY` (ilan analizi YZ sınırı, vars. 300), `JSEARCH_MONTHLY` (vars. 200), `APIFY_MONTHLY_RUNS` (vars. 30).
- Bir anahtar değişirse hem Vercel'de hem GitHub secrets'ta güncelle.

### Vercel build komutu (proje ayarında)

```
DATABASE_URL=$DATABASE_URL_UNPOOLED npm run db:migrate && npm run build
```
Migration'lar her deploy'da otomatik uygulanır (şu an 0000–0018).

## 3. Teknoloji ve klasörler

Next.js 16 App Router, TypeScript strict, Tailwind 4 (tasarım token'ları `web/app/globals.css`), Drizzle ORM + postgres.js, Better Auth, Playwright e2e, node:test birim testleri. Kod `web/` altında.

| Yol | İçerik |
|---|---|
| `web/app/(app)/` | Uygulama sayfaları: `ilanlar`, `firmalar`, `ilgilendiklerim`, `profil` (Arama profili, Gerçekler, Belgeler, Genel CV, Hesap), `uyelik`, `admin` (Sağlık, Davetler, Kullanıcılar, Tarama) |
| `web/app/(marketing)/` | Ana sayfa (üyelik penceresi, sabit üst çubuk) |
| `web/collect/` | İlan toplayıcı: `run.ts` (ana akış, advisory lock 7311006), `kariyer.ts`, `boards.ts` (Greenhouse/Lever/Ashby), `remotive.ts`, `jsearch.ts`, `apify.ts`, `queries.ts`, `quota.ts`, `normalize.ts` |
| `web/lib/` | İş mantığı: `score.ts` (puanlama v2), `ad-sections.ts` + `ad-skills.ts` (ilan bölümleri ve beceri çıkarma), `skills/*.json` (614 terimlik sözlük), `seniority.ts`, `seniority-ai.ts`, `geo.ts` + `places.ts` (konum kodları), `company-name.ts`, `job-cluster.ts` (tekrar birleştirme), `cv-*.ts` (CV ayıklama, sıralama, şablon çizimi, ilana uyarlama, CV puanı), `job-cv.ts`, `health*.ts` (admin sağlık), `plans.ts` (üyelik fiyatları), `student*.ts` (.edu.tr doğrulama) |
| `web/db/schema.ts`, `web/drizzle/` | Şema ve migration'lar |
| `web/scripts/` | CLI'lar (collect, backfill'ler, seniority-ai, reset-link, screens) |
| `web/e2e/` | Playwright testleri |
| `web/assets/cv-template/`, `web/assets/fonts/` | CV şablonu (kişisel veriden arındırılmış) ve fontlar |
| `.github/workflows/` | `collect.yml` (gece toplama, 00:00 UTC + elle), `seviye-detay.yml` (kariyer.net ayrıntı tamamlama + AI seviye, elle) |
| `docs/` | `PLAN.md`, `LOG.md`, `SORUNLAR.md`, `g1-eslesme-degerlendirme.md`, `screens/` |

## 4. Yerelde çalıştırma ve test

```bash
cd web && npm ci
# Postgres 16 gerekir. Örnek: 127.0.0.1:54329, kullanıcı postgres
createdb -h 127.0.0.1 -p 54329 -U postgres findjob_main
DATABASE_URL=postgres://postgres@127.0.0.1:54329/findjob_main npm run db:migrate
npm run dev

npm run typecheck && npm run lint        # lint, tokens:check'i de çalıştırır (sabit renk yasak)
npm run test:unit                         # ~440 test
npm run build                             # e2e'den ÖNCE şart: Playwright son build'i `next start` ile sunar
E2E_PORT=3190 TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/findjob_main npx playwright test   # ~130 test
npm run contrast                          # iki temada renk kontrastı
```
Son durumda (4d6570e) hepsi geçiyor: 439 birim, 130 e2e.

## 5. Veri akışı

1. **Toplama** her gece iki yerden: Vercel cron `/api/cron/collect` (300 sn sınırı) ve GitHub Actions `collect.yml` (sınır yok, daha kapsamlı). Admin panelindeki "Şimdi ilan tara" da aynı akışı çalıştırır. Kilit sayesinde aynı anda iki tarama olmaz.
2. Kaynaklar: kariyer.net (arama API'si + ayrıntı API'si), Remotive, Greenhouse (gitlab, cloudflare, datadog, databricks, airbnb), Lever (spotify, palantir), Ashby (ashby, linear, notion), LinkedIn (JSearch `/search-v2`, yoksa `/search`; Apify asenkron, yarım kalan çalıştırma bir sonraki taramada alınır).
3. Teknik olmayan ilanlar ayıklanır; konum kodlanır (`places`, `country_codes`, `all_turkey`, `work_mode`, `tr_eligible`); firma adı okunur hale getirilir; tekrarlar `cluster_id` ile birleşir.
4. **Seviye:** başlık > yıl > kariyer.net "Pozisyon Seviyesi" (`jobPositionInformation.positionLevelText`, `jobCandidateCriteria.experienceText`; 6 Ara'da gerçek sayfada doğrulandı) > açıklama > yapay zekâ (güven ≥0,7, günde en çok 300, 30 günde bir). Belirsizler listede varsayılan gizli (`belirsiz=1` ile görünür).
5. Gece canlılık kontrolü kapanan ilanları işaretler.

**8 Aralık durumu:** 3.550 açık ilan, 529 belirsiz seviye (%15), 263 LinkedIn ilanı, 4 kullanıcı.

## 6. Bitmiş özellikler (özet)

- Davetle kayıt, 20 üye sınırı (kod + DB tetikleyicisi), admin rol verme, şifre yenileme linki, kullanıcı silme.
- Arama profili: seviye (çoklu), alan, konum (kodlu otomatik tamamlama, "Türkiye (tümü)"), uzaktan/Türkiye geneli seçenekleri.
- İlan listesi ve filtreler, ilan sayfası, Hedef firma, İlgilendiklerim, "Bana uygun değil", doğrulama (ilan açık mı, firma sitesi).
- **Eşleşme raporu (puanlama v3, yüzde %):** "Beceri ve istekler" 35 (ilanın her isteği `job_analysis`'ten, yoksa kural analizinden profile göre ✓/✗/? + neden; zorunlu 2×, tercih 1×, bilinmeyen yarım; `lib/score-req.ts`), SCORE_VERSION 3, kayıtlı puanda istek satırı yok (rapor/firma dökümü canlı). Güven: < 3 istek ya da yalnız kural analizi "low". Eski v2 dökümü: beceri 35, rol 15, deneyim 15 (sqrt eğrisi), BM25 15, koşullar 10, tazelik/güven 10; ağırlıklar `score_weights` tablosunda. Gerçek 20 ilanda beceri çıkarma kesinliği %97, duyarlılığı %99 (`docs/g1-eslesme-degerlendirme.md`; etiketler model taslağı, gözden geçirilmeli).
- **Gerçekler:** canlı CV önizleme, bölüm ve madde sıralama (sürükle-bırak + klavye). Bu sıra genel CV'nin sırasıdır.
- **Genel CV** (Profil → Genel CV, PDF/Word) ve **ilana özel CV:** eşleşme raporunun altındaki "İlana uygun CV hazırla". Önce eksik beceriler için "Bunlar sende var mı?" diye sorar ("Var" denince aynı kartta isteğe bağlı "Nerede kullandın?" seçimi açılır, açılır pencere yok); kayıtları, madde/teknoloji/beceri sıralarını ilgiye göre öne alır; isteğe bağlı olarak yapay zekâyla (`cv-tailor` skill'i, bir uyarlama = 1 AI işlemi) madde metinlerini, özeti ve başlık satırını gerçeklerin sınırında yeniden yazar (madde madde doğrulanır, geçmeyen özgün kalır); önizlemede değişen metin yeşil, köşedeki düğmeyle eski (genel) / yeni CV geçişi, tek satır puan farkı. `job_cv` tablosunda ayrı saklanır.
- CV ayıklama (PDF/Word, kural + yapay zekâ, önizlemeli). CV her zaman İngilizce, mail ilanın dilinde. CV şablonu kullanıcının şablonunun birebir kopyası.
- Başvuru paketi, ilansız firmaya genel başvuru maili (mail uygulamasında açılır, gönderen kullanıcıdır).
- Üyelik: ana sayfada ve /uyelik'te planlar (Standart 149 TL/ay, 3 ay 379 TL; Öğrenci 75 TL/ay, 3 ay 180 TL; tasarruf yüzdesi hesaplanır). **Ödeme kapalı**, düğme "Ödeme yakında". Öğrenci doğrulama .edu.tr mailine 6 haneli kodla yapılır (Resend anahtarı gerekir).
- Koyu tema varsayılan, açık tema (sağ üstte güneş/ay düğmesi; seçim profilde de saklanır). İlan ve firma başlıkları yeşil, metin içi bağlantılar yeşil.
- Admin **Sağlık** sayfası: genel skor, veri kalitesi, doğruluk örneklemi (seviye/konum etiketleme), altyapı, otomatik yapılacaklar; Tarama sayfasında LinkedIn kotası.

## 7. Bağlayıcı kararlar (değiştirmeden önce Serhun/Beyza'ya sor)

- LinkedIn'e sahte veya test hesabıyla giriş yapılıp veri çekilmez. Eklenti yalnız kullanıcının açtığı sayfayı okur; başvuruyu asla kendi göndermez.
- CV'ye uydurma bilgi girmez. Eksik beceri yalnız kullanıcı "Var" derse eklenir.
- Kullanıcı şifreleri kimseye gösterilmez; admin yalnız yenileme linki üretir.
- Analitik yalnız admin görür; kullanıcı yalnız "doğrulandı" rozetini görür.
- Üretim veritabanında silme/yıkıcı işlem yalnız açık istekle yapılır.
- Repo herkese açık: anahtar, kişisel veri, gerçek CV commit'lenmez.
- Satışa açılmadan önce: Vercel Pro, kariyer.net/Apify yerine lisanslı veri kaynakları, şirket + iyzico/PayTR, mesafeli satış sözleşmeleri, KVKK (yurt dışı aktarım, VERBİS kontrolü).
- Tempo günde 4 saat, haftada 7 gün.

## 8. Sıradaki işler

1. **`docs/SORUNLAR.md` (bir sonraki toplu güncelleme):**
   - S-1 açık tema renkleri: sol menü siyah, filtre ve kutucuklar gri, tikler yeşil.
   - S-2 "Uzaktan" seçilince Hindistan ilanları geliyor.
   - S-3 gıda mühendisi, laboratuvar teknikeri gibi teknik olmayan ilanlar geliyor. **Karar bekliyor:** "Tüm mühendislik alanları" yalnız yazılım/BT mühendisliklerini mi kapsar, tüm mühendislikleri mi?
   - S-4 az beceri bulunan ilanda puan şişiyor ("Mobil Teknisyen" örneği, %81).
   - S-5 üyelik sayfasındaki yapay zekâ limiti yazısı.
2. **`docs/PLAN.md` v5:**
   - V5 meslek sınıflandırması (ISCO-08 tabanlı, tüm meslekler).
   - V6 Python ile öğrenen ağırlıklar ve seviye sınıflandırıcı (GitHub Actions, `DATABASE_URL` secret hazır).
   - V7'den kalanlar: TR/EN dil seçeneği, panel ana sayfası, ön yazı, Ayarlar → Bağlantılar.
   - V8 Chrome eklentisi.
3. Kazanç planı ve takvim: kapalı beta Mart 2027, lansman Mayıs 2027 (ayrıntı aşağıdaki belgede).
4. Jooble, Careerjet, Hunter kaynakları (anahtarlar gelince).

## 9. Çalışma düzeni ve tuzaklar

- **Orkestratör/işçi düzeni:** Planlayan oturum işi bağımsız parçalara böler. Her parça ayrı bir git worktree'de (`git worktree add ../xN -b <dal> main`), ayrı test veritabanında (`findjob_xN`) ve ayrı `E2E_PORT` ile yapılır. Sonra `main`'e birleştirilir ve tam test koşulur.
- **Migration çakışması** (paralel dallar aynı numarayı alırsa): `drizzle/meta`'da main'in sürümünü tut (`git checkout --ours`), dalın SQL'ini çıkar, `npx drizzle-kit generate --name <ad>` ile yeniden üret. Elle yazılmış INSERT ya da fonksiyon varsa üretilen dosyaya geri ekle.
- **`tsx` betiklerinde üst düzey `await` yok** (CJS çıktısı); `main().catch(...)` kalıbını kullan.
- **Toplu işler doğrudan adresle bağlanmalı;** havuzlu adres büyük yazmalarda bağlantıyı koparır. Uzun süren kilit işleminde `set local idle_in_transaction_session_timeout = 0` var (Neon'un boşta bekleme kesmesine karşı).
- **e2e:** build'siz koşma; eski build test edilir. `getByLabel("Önizleme", { exact: true })` kullan (CV önizlemesiyle çakışıyor). Tema geçişi animasyonlu, renk testlerinde `expect.poll` kullan. e2e `docs/screens` PNG'lerini yeniden yazar; commit'ten önce geri al.
- **kariyer.net:** ilan HTML sayfaları bot korumalı (403). Toplayıcı API'yi kullanır; korumayı aşmaya çalışma.
- **JSearch `/search-v2` yanıt alanları tahmine dayalı** (parser iki biçimi de okur). İlk gerçek çalıştırmada admin Tarama tablosundan doğrula.
- **Commit sonu:** oturumun kendi atıf satırları; push için `git -c push.negotiate=true push origin main`.

## 10. Belgeler

Bu belgeler Beyza'nın claude.ai hesabında. Görmek için Beyza'nın paylaşması ya da dışa aktarması gerekir:
- Ürün planı v4/v5 (kararlar K1–K24): https://claude.ai/artifact/MofsZuGx7KnRSPZXn7eTha
- Kazanç planı (takvim, fiyat, gelir senaryoları, dikkat edilecekler): https://claude.ai/artifact/ENAdc7XG35ssPpvShrJvht
- Dışarıdan değerlendirme raporu: https://claude.ai/artifact/XyYggyE4KjdCVEUhvTyHyV
