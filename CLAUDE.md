# FindJob — Claude için başlangıç

Önce `docs/HANDOFF.md`'yi oku (proje, hesaplar, çalıştırma, kararlar, tuzaklar). Sonra `docs/PLAN.md` ve `docs/SORUNLAR.md`.

Kısa kurallar:
- Kullanıcıyla Türkçe konuş; arayüz metinleri Türkçe, CV içeriği İngilizce.
- `main`'e push canlıya çıkar. Önce `npm run typecheck && npm run lint && npm run test:unit && npm run build` ve tam e2e (`web/`, build'den sonra) geçmeli.
- Repo herkese açık: anahtar, şifre, kişisel veri commit'leme.
- Üretim veritabanında yıkıcı işlem yalnız açık istekle.
- CV'ye uydurma bilgi yok; LinkedIn'e sahte hesapla veri çekme yok; eklenti başvuruyu kendisi göndermez.
- En küçük tam değişiklik; mantık değişikliğine test; sabit renk yok (token kullan).
