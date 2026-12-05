# findjob web

Next.js 16 (App Router, TypeScript strict) + Tailwind CSS 4 + shadcn/ui tarzı bileşenler + Drizzle ORM (`postgres` sürücüsü) + Better Auth. Arayüz Türkçe, telefon öncelikli. Bu aşamada: tasarım token'ları (açık/karanlık tema), gezinme, davetle kayıt, giriş, admin davet sayfası ve boş durumlu sayfa taslakları.

Better Auth sürümü: **1.7.29** (`package.json`'da sabit; en az 1.7.16 gerekir).

## Kurulum

```bash
cd web
npm install
cp .env.example .env.local        # DATABASE_URL, BETTER_AUTH_SECRET (openssl rand -base64 32), BETTER_AUTH_URL
npm run db:migrate                # Drizzle migration'larını uygular (tablolar + 5 kullanıcı tetikleyicisi)
npm run seed:admin -- --email admin@ornek.com --password 'en-az-10-karakter' [--name 'Ad Soyad']
npm run dev                       # http://localhost:3000
```

Canlıda ilk admini `seed:admin` yerine `/kurulum` ile oluştur (aşağıdaki "İlk kurulum"); böylece şifreni yalnız sen yazarsın.

`seed:admin` tek admin kuralını uygular: zaten bir admin varsa yenisini oluşturmaz. Admin e-postası koda gömülü değildir.
Neon için `DATABASE_URL` olarak havuzlu (pooled) bağlantı dizesini ver; aynı kod yerel PostgreSQL ile de çalışır.

## İlk kurulum

Canlıya ilk çıkışta admin hesabını, kimse şifreni görmeden tek seferlik `/kurulum` sayfasıyla oluşturursun.

1. Vercel'de ortam değişkeni tanımla: `SETUP_TOKEN` (en az 32 karakter; `openssl rand -base64 32`) ve yeniden dağıt.
2. `https://<alan-adın>/kurulum?token=<SETUP_TOKEN>` adresini aç.
3. Ad, e-posta ve şifreni gir. Hesap `admin` olarak oluşur, giriş yapılır ve `/admin/davetler`'e gidilir.
4. İstersen `SETUP_TOKEN`'ı Vercel'den kaldır.

Sayfa yalnızca veritabanında hiç kullanıcı yokken ve token doğruyken açılır; diğer her durumda (token yok/yanlış, `SETUP_TOKEN` tanımsız ya da 32 karakterden kısa, en az bir kullanıcı var) 404 döner. Normal kayıt davetsiz yine reddedilir; bu sayfa davet kontrolünü gevşetmez. Kullanıcı sayısı kontrolü ve ekleme, davet/kayıtla aynı advisory kilit altında tek transaction'dadır: eşzamanlı iki istekten yalnız biri admin olur.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run build` | Üretim derlemesi (tip denetimi dahil) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run contrast` | Token kontrast tablosunu `app/globals.css`'ten hesaplar (aşağıdaki tablolar bunun çıktısı) |
| `npm run db:generate` | Şemadan yeni migration üretir |
| `npm run test:e2e` | Build + Playwright testleri |
| `npm run screens` | Ekran görüntüleri (çalışan sunucu gerekir, aşağıya bak) |

## Test

Playwright, `next start` ile üretim derlemesini ayrı bir **test veritabanına** karşı başlatır. Her testten önce `public` şeması silinip migration'lar yeniden uygulanır; bu yüzden `TEST_DATABASE_URL` asla gerçek veritabanına işaret etmemeli.

```bash
# geçici yerel küme (PostgreSQL 16, root değilsen runuser gerekmez)
B=/usr/lib/postgresql/16/bin
$B/initdb -D /tmp/fjpg/data -A trust -U postgres
$B/pg_ctl -D /tmp/fjpg/data -o "-p 54329 -k /tmp/fjpg -c listen_addresses=127.0.0.1" -l /tmp/fjpg/log start
createdb -h 127.0.0.1 -p 54329 -U postgres findjob_test

export TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/findjob_test
npm run test:e2e                  # CHROME_PATH ile Chrome yolu verilebilir (varsayılan /usr/bin/google-chrome)
```

Kapsam (25 test): davetsiz/geçersiz/kullanılmış/süresi dolmuş/iptal kod reddi, geçerli davetle kayıt, aynı davetin ikinci kullanımı, aynı koda eşzamanlı iki kayıttan yalnız birinin geçmesi, kayıt başarısızsa davet hakkının iadesi, rolün istemciden belirlenememesi, giriş/çıkış, 30 günlük çerez, korumalı rotaların girişsiz yönlendirilmesi, member kullanıcının `/admin`'e girememesi, admin arayüzünden davet üretme/iptal, 5 kullanıcıda davet üretiminin kapanması (arayüz + sunucu + kayıt), veritabanı tetikleyicisinin 6. kullanıcıyı (eşzamanlı eklemede de) reddetmesi, `/kurulum` (token yok/yanlış 404, ilk admin, ikinci deneme 404, kapanan formun reddi, eşzamanlı iki denemeden tek admin, davetsiz kayıt hâlâ reddedilir), tema (sistem tercihi, ilk yüklemede geçiş/parlama yok, 220 ms geçiş, `prefers-reduced-motion`).

Ekran görüntüleri: test veritabanına karşı bir sunucu başlat, sonra
`SHOTS_URL=http://localhost:3100 SCREENS_DIR=./screens npm run screens` (açık/karanlık × 390/1440 px; landing, giriş, ilanlar boş durumu, admin davetler).

## Mimari notlar

- **Davetle kayıt sunucuda zorlanır.** Better Auth `hooks.before` (`/sign-up/email`) daveti tek transaction içinde (advisory kilit + `UPDATE invites SET used_at=now() WHERE code=$1 AND used_at IS NULL AND revoked_at IS NULL AND expires_at>now() RETURNING id`) tüketir; kullanıcı sayısı da aynı kilit altında sayılır. `hooks.after` kullanıcıyı davete (`used_by`) bağlar, kayıt başarısızsa hakkı geri verir. `databaseHooks.user.create.before` kayıt uç noktası dışındaki her kullanıcı oluşturmayı reddeder. İlk admin `seed:admin` ile doğrudan veritabanına eklenir.
- **5 kullanıcı sınırı** üç yerde: davet üretiminde, kayıtta (aynı kilit) ve veritabanında (`drizzle/0001_user_limit_trigger.sql`, `BEFORE INSERT` tetikleyicisi). Sınırı değiştirmek için `lib/constants.ts` ve tetikleyici birlikte güncellenmeli.
- **Oturum** 30 gün. **Hız sınırı** Better Auth `rateLimit.storage = "database"` (`rate_limit` tablosu); testlerde `AUTH_RATE_LIMIT=off`.
- **Rota koruması:** `proxy.ts` (Next 16'da middleware'in yeni adı) çerezsiz isteği `/giris?sonra=...`'a yönlendirir; `/admin` için gerçek oturum ve rol denetler. Sunucu bileşenleri de oturumu/rolü yeniden denetler (`lib/session.ts`).
- **Tema:** `next-themes` (sınıf tabanlı, varsayılan sistem). Renk/zemin/kenarlık geçişi 220 ms, `prefers-reduced-motion`'da yok. Dört token seti: açık/karanlık × **paper** (sayfa, kartlar) ve **ink** (sol ray, vitrin bantları; her iki temada koyu, karanlık temada daha derin siyah). Ayrıntı `app/globals.css`.
- **Fontlar:** `next/font/google` yok. Archivo (`@fontsource-variable/archivo`, `wdth` ekseni) ve Geist/Geist Mono (`geist` paketi, `next/font/local`). `ğ ş ı İ ç ö ü` glifleri kontrol edildi.
- shadcn/ui kayıt sunucusuna bu ortamdan erişilemediği için bileşenler (`components/ui`) shadcn stilinde elle yazıldı; `components.json` mevcut.

## Kontrast (WCAG 2.x)

Metin için eşik 4,5:1, büyük metin ve grafik/kontrol kenarı için 3:1. `npm run contrast` çıktısı:

### Açık tema · paper (sayfa, kartlar)

| Çift | Ön | Arka | Oran | Eşik | Sonuç |
|---|---|---|---|---|---|
| Ana metin / sayfa | `#111112` | `#F4F2EE` | 16.88:1 | 4.5:1 | geçti |
| Ana metin / kart | `#111112` | `#FBFAF8` | 18.09:1 | 4.5:1 | geçti |
| İkincil metin / sayfa | `#5C5A56` | `#F4F2EE` | 6.15:1 | 4.5:1 | geçti |
| İkincil metin / kart | `#5C5A56` | `#FBFAF8` | 6.60:1 | 4.5:1 | geçti |
| İkincil metin / hover zemini | `#5C5A56` | `#ECE9E3` | 5.68:1 | 4.5:1 | geçti |
| Soluk büyük başlık / sayfa (yalnız büyük metin) | `#8A877F` | `#F4F2EE` | 3.21:1 | 3:1 | geçti |
| Birincil buton metni | `#F4F2EE` | `#111112` | 16.88:1 | 4.5:1 | geçti |
| Vurgu zeminli metin | `#FFFFFF` | `#CC2A1A` | 5.37:1 | 4.5:1 | geçti |
| Vurgu (nokta, çizgi, odak halkası) / sayfa | `#CC2A1A` | `#F4F2EE` | 4.80:1 | 3:1 | geçti |
| Form kontrol kenarı / sayfa | `#8A877F` | `#F4F2EE` | 3.21:1 | 3:1 | geçti |
| Form kontrol kenarı / kart | `#8A877F` | `#FBFAF8` | 3.44:1 | 3:1 | geçti |
| Başarı metni / sayfa | `#1F7A47` | `#F4F2EE` | 4.78:1 | 4.5:1 | geçti |
| Uyarı metni / sayfa | `#8A5A00` | `#F4F2EE` | 5.30:1 | 4.5:1 | geçti |
| Hata metni / sayfa | `#C42B1C` | `#F4F2EE` | 5.06:1 | 4.5:1 | geçti |
| Hata metni / kart | `#C42B1C` | `#FBFAF8` | 5.43:1 | 4.5:1 | geçti |

### Açık tema · ink (sol ray, vitrin bantları)

| Çift | Ön | Arka | Oran | Eşik | Sonuç |
|---|---|---|---|---|---|
| Ana metin / sayfa | `#F4F2EE` | `#0E0E0F` | 17.26:1 | 4.5:1 | geçti |
| Ana metin / kart | `#F4F2EE` | `#161618` | 16.16:1 | 4.5:1 | geçti |
| İkincil metin / sayfa | `#A3A19C` | `#0E0E0F` | 7.47:1 | 4.5:1 | geçti |
| İkincil metin / kart | `#A3A19C` | `#161618` | 7.00:1 | 4.5:1 | geçti |
| İkincil metin / hover zemini | `#A3A19C` | `#1C1C1F` | 6.59:1 | 4.5:1 | geçti |
| Soluk büyük başlık / sayfa (yalnız büyük metin) | `#7E7C77` | `#0E0E0F` | 4.63:1 | 3:1 | geçti |
| Birincil buton metni | `#111112` | `#F4F2EE` | 16.88:1 | 4.5:1 | geçti |
| Vurgu zeminli metin | `#0E0E0F` | `#FF5A4A` | 6.26:1 | 4.5:1 | geçti |
| Vurgu (nokta, çizgi, odak halkası) / sayfa | `#FF5A4A` | `#0E0E0F` | 6.26:1 | 3:1 | geçti |
| Form kontrol kenarı / sayfa | `#7A7873` | `#0E0E0F` | 4.37:1 | 3:1 | geçti |
| Form kontrol kenarı / kart | `#7A7873` | `#161618` | 4.10:1 | 3:1 | geçti |
| Başarı metni / sayfa | `#4CC38A` | `#0E0E0F` | 8.71:1 | 4.5:1 | geçti |
| Uyarı metni / sayfa | `#E5B045` | `#0E0E0F` | 9.76:1 | 4.5:1 | geçti |
| Hata metni / sayfa | `#FF6B5C` | `#0E0E0F` | 6.90:1 | 4.5:1 | geçti |
| Hata metni / kart | `#FF6B5C` | `#161618` | 6.46:1 | 4.5:1 | geçti |

### Karanlık tema · paper (sayfa, kartlar)

| Çift | Ön | Arka | Oran | Eşik | Sonuç |
|---|---|---|---|---|---|
| Ana metin / sayfa | `#F4F2EE` | `#0E0E0F` | 17.26:1 | 4.5:1 | geçti |
| Ana metin / kart | `#F4F2EE` | `#161618` | 16.16:1 | 4.5:1 | geçti |
| İkincil metin / sayfa | `#A3A19C` | `#0E0E0F` | 7.47:1 | 4.5:1 | geçti |
| İkincil metin / kart | `#A3A19C` | `#161618` | 7.00:1 | 4.5:1 | geçti |
| İkincil metin / hover zemini | `#A3A19C` | `#1C1C1F` | 6.59:1 | 4.5:1 | geçti |
| Soluk büyük başlık / sayfa (yalnız büyük metin) | `#7E7C77` | `#0E0E0F` | 4.63:1 | 3:1 | geçti |
| Birincil buton metni | `#111112` | `#F4F2EE` | 16.88:1 | 4.5:1 | geçti |
| Vurgu zeminli metin | `#0E0E0F` | `#FF5A4A` | 6.26:1 | 4.5:1 | geçti |
| Vurgu (nokta, çizgi, odak halkası) / sayfa | `#FF5A4A` | `#0E0E0F` | 6.26:1 | 3:1 | geçti |
| Form kontrol kenarı / sayfa | `#7A7873` | `#0E0E0F` | 4.37:1 | 3:1 | geçti |
| Form kontrol kenarı / kart | `#7A7873` | `#161618` | 4.10:1 | 3:1 | geçti |
| Başarı metni / sayfa | `#4CC38A` | `#0E0E0F` | 8.71:1 | 4.5:1 | geçti |
| Uyarı metni / sayfa | `#E5B045` | `#0E0E0F` | 9.76:1 | 4.5:1 | geçti |
| Hata metni / sayfa | `#FF6B5C` | `#0E0E0F` | 6.90:1 | 4.5:1 | geçti |
| Hata metni / kart | `#FF6B5C` | `#161618` | 6.46:1 | 4.5:1 | geçti |

### Karanlık tema · ink (sol ray, vitrin bantları)

| Çift | Ön | Arka | Oran | Eşik | Sonuç |
|---|---|---|---|---|---|
| Ana metin / sayfa | `#F4F2EE` | `#08080A` | 17.90:1 | 4.5:1 | geçti |
| Ana metin / kart | `#F4F2EE` | `#111113` | 16.87:1 | 4.5:1 | geçti |
| İkincil metin / sayfa | `#A3A19C` | `#08080A` | 7.75:1 | 4.5:1 | geçti |
| İkincil metin / kart | `#A3A19C` | `#111113` | 7.31:1 | 4.5:1 | geçti |
| İkincil metin / hover zemini | `#A3A19C` | `#17171A` | 6.93:1 | 4.5:1 | geçti |
| Soluk büyük başlık / sayfa (yalnız büyük metin) | `#7E7C77` | `#08080A` | 4.80:1 | 3:1 | geçti |
| Birincil buton metni | `#111112` | `#F4F2EE` | 16.88:1 | 4.5:1 | geçti |
| Vurgu zeminli metin | `#08080A` | `#FF5A4A` | 6.49:1 | 4.5:1 | geçti |
| Vurgu (nokta, çizgi, odak halkası) / sayfa | `#FF5A4A` | `#08080A` | 6.49:1 | 3:1 | geçti |
| Form kontrol kenarı / sayfa | `#7A7873` | `#08080A` | 4.54:1 | 3:1 | geçti |
| Form kontrol kenarı / kart | `#7A7873` | `#111113` | 4.28:1 | 3:1 | geçti |
| Başarı metni / sayfa | `#4CC38A` | `#08080A` | 9.03:1 | 4.5:1 | geçti |
| Uyarı metni / sayfa | `#E5B045` | `#08080A` | 10.13:1 | 4.5:1 | geçti |
| Hata metni / sayfa | `#FF6B5C` | `#08080A` | 7.16:1 | 4.5:1 | geçti |
| Hata metni / kart | `#FF6B5C` | `#111113` | 6.74:1 | 4.5:1 | geçti |
