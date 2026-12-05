# FindJob – Web (Vercel) v2

Hedef: Davetle girilen, ücretsiz, en fazla 5 kişilik bir iş arama sitesi. Bilgisayar ve Yazılım Mühendisliği dallarında dünya çapında ilan ve firma bulur, firmaları doğrular, ilana özel CV ve mail hazırlar. Bilgisayar kapalıyken de çalışır.

Kapsam dışı: Ücretli servis/API, LinkedIn/Indeed kazıma, sunucudan onaysız mail, çalışma zamanında LLM (F3'te isteğe bağlı, yalnız herkese açık ilan metni için), ilan metnini yeniden yayınlama.

Bitti sayılır (F1):
1. Site Vercel'de yayında. Davet linkiyle kayıt ve 30 günlük oturum çalışıyor.
2. Onboarding ile arama profili ve CV gerçekleri giriliyor.
3. Gece tarama GitHub Actions'ta çalışıyor ve ilanlar puanlı kartlar olarak görünüyor.
4. Firmalar sayfası ve doğrulama kuyruğu çalışıyor. ✓/✗ kuralları uygulanıyor.
5. Temas için hazır mail kullanıcının kendi mail penceresinde açılıyor ve CV indiriliyor.
6. "Benim için tara" günde 1 kez çalışıyor.
7. Celal'in bilgisayardaki verisi taşınmış.
8. KVKK metni ve hesap silme mevcut.

## Mimari

- **GitHub Actions** (SerhunS/findjob, özel repo). Gece pipeline şu adımları yapar: toplama, normalize, rol sınıflama, firmaya bağlama, site analizi ve doğrulama puanı. "Benim için tara" kısa bir ek koşu tetikler.
- **Neon Postgres** (Free). Ortak havuz: ilan, firma, kanıt, doğrulama olayları. Kişisel: profil, gerçekler, puan, başvuru, temas. Kullanıcıya özel puanlama `score_jobs_for_user()` SQL fonksiyonu ile yapılır. İlan metni saklanmaz.
- **Vercel** (Hobby, Next.js). Panel, davet ve giriş, kullanıcı işlemleri, paket üretimi (G0-2'de kesinleşecek).
- **Firma kimliği:** alan adı (eTLD+1). Kanıtlar üçe ayrılır: kimlik, alaka, iletişim. Otomatik ✓ için en az bir güçlü kanıt gerekir. Kullanıcının ✓/✗ kararı belirli bir bilgi demetine bağlanır.
- Ayrıntı: research/D1_veri_ve_dogrulama.md, research/D2_site_haritasi_ve_tasarim.md

## Görevler

| ID | Görev | Mod | Bağımlı | İşçi modeli | Bitti kriteri | Durum |
|----|-------|-----|---------|-------------|---------------|-------|
| G0 | Karar turları (grill-me) | sıralı | - | orkestratör | Açık soru kalmadı | sürüyor (D3 sonrası son tur) |
| D3 | Ücretsiz yapay zekâ + iyileştirmeler | paralel | G0 tur 2 | opus/high | Rapor | bitti |
| D1 | Veri + doğrulama çözümü | paralel | G0 tur 1 | opus/high | Rapor | bitti |
| D2 | Site haritası + tasarım | paralel | G0 tur 1 | opus/high | Rapor | bitti |
| K0 | Hesaplar: Vercel ✓, Neon ✓, GitHub repo SerhunS/findjob ✓ (push çalışıyor) | sıralı | G0 | kullanıcı + orkestratör | Repo erişilebilir | bitti |
| F0-1 | Spike: kariyer.net ve diğer kaynaklara Actions'tan erişim | paralel (dalga 1) | K0 | sonnet/medium | Kesin hüküm + kanıt | bitti |
| F0-2 | Şema v1 (Neon) + SQLite → Postgres taşıma betiği + yanlış eşleşme regresyon seti | paralel (dalga 1) | G0 | sonnet/medium | Test dalında sayılar eşleşiyor | bekliyor |
| F0-3 | Next.js iskeleti: açık+karanlık tema, ray/alt menü, Better Auth davet + giriş, admin davetler | paralel (dalga 1) | G0 | sonnet/medium | Build+test yeşil, davetsiz kayıt engelli, ekran görüntüleri | bitti |
| F1-1 | Kaynak adaptörleri (kariyer.net, Remotive, RemoteOK, Himalayas, Jobicy, Arbeitnow, Greenhouse/Lever/Ashby) + normalize + taksonomi | paralel (dalga 2) | F0-1, F0-2 | sonnet/medium | Gece koşusu yeşil, ilanlar DB'de | bekliyor |
| F1-2 | Firma anahtarı, alan adı keşfi (DNS), site analizi, doğrulama puanı v2 | paralel (dalga 2) | F0-2 | sonnet/medium | Regresyon seti geçiyor (Check Point/STM/TurkNet otomatik ✓ almıyor) | bekliyor |
| F1-3 | Onboarding + Profil + gerçekler | paralel (dalga 2) | F0-3 | sonnet/medium | 8 adım kaydediliyor | bekliyor |
| F1-11 | Rol bazlı CV'ler: kullanıcı birden çok hedef rol seçer (ör. DevOps, Network, Backend), her rol için ayrı temel CV (özet, beceri vurgusu, madde seçimi/sırası) düzenlenir, PDF/Word indirilir; ilan paketi ilanın rolüne uyan temel CV'den türer | sıralı | F1-3, F1-4 | sonnet/medium | 3 rol için 3 ayrı CV üretiliyor, yalnız gerçeklerden | onay bekliyor |
| F1-4 | İlanlar + puanlama SQL + paket üretimi | sıralı | F1-1, F1-3 | sonnet/medium | Kartlar ve paket çalışıyor | bekliyor |
| F1-5 | Firmalar + Doğrulama (olay modeli, geri alma) + Temas + Takip | sıralı | F1-2, F1-4 | sonnet/medium | ✓/✗ kuralları testli | bekliyor |
| F1-6 | Benim için tara (kota + SQL + workflow_dispatch), saklama/silme işleri | sıralı | F1-4 | sonnet/medium | Günde 1 sınırı çalışıyor | bekliyor |
| F1-7 | Yayın + Celal verisinin taşınması | sıralı | F1-5 | orkestratör | Canlı URL, veri görünüyor | bekliyor |
| F1-8 | Denetim: web-design-guidelines + bağımsız güvenlik/kod incelemesi | paralel | F1-7 | sonnet/medium | Kritik bulgu yok | bekliyor |
| F1-9 | Geçiş: Windows görevlerini kapat | sıralı | F1-8 | orkestratör | Onayla kapatıldı | bekliyor |

F2 (sonra): ek ATS'ler, Adzuna/Jooble, HN, Wikidata, teknoparklar, GLEIF. F3: Common Crawl, OSM, opsiyonel LLM.
