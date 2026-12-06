# Sorun listesi (sonraki toplu güncellemede çözülecek)

Kullanıcının bildirdiği, henüz çözülmemiş sorunlar. Her güncellemede buradan toplu alınır; çözülen satır "Çözüldü" bölümüne taşınır.

| # | Tarih | Sorun | Muhtemel sebep / not | Öncelik |
|---|---|---|---|---|
| S-1 | 6 Ara | Açık tema: sol menü (İlanlar, Firmalar…) siyah olsun; filtre kutusu arka planı gri, ilan ve firma kutucukları da aynı gri; işaretlenen kutucuklar (tik) buton yeşili | Tasarım isteği; açık tema token'ları (sidebar, surface, checkbox accent) | Orta |
| S-2 | 6 Ara | "Uzaktan ilanlar da gelsin" seçilince Hindistan ilanları çıkıyor | Uzaktan + Türkiye'den uygunluk "unknown" olanlar gösteriliyor; tek yabancı ülkeye bağlı uzaktan ilanlar 'unknown' yapıldı (V1 düzeltmesi). Kural: uzaktanda ülke Türkiye değilse ve "her yerden" denmiyorsa ayrı seçenek / varsayılan gizli | Yüksek |
| S-3 | 6 Ara | Yazılım/teknik filtrelerle "Gıda Mühendisi", "Laboratuvar Teknikeri" gibi ilanlar geliyor | Profilde "Tüm mühendislik alanları" seçiliyse alan kısıtı yok; ayrıca alan sınıflandırıcı teknik olmayan ilanlara alan atıyor ("Mobil Teknisyen" → Mobil). Seçili alan varsa yalnız o alanlar; "Tüm mühendislik" yalnız yazılım/BT mühendislik alanları mı, tüm meslekler mi — karar gerekli | Yüksek |
| S-4 | 6 Ara | "Otokoç Kamyon-Mekanik Mobil Teknisyeni" ilanı %81 eşleşme gösteriyor | (1) Başlıktaki "Mobil" kelimesi alanı "Mobil (uygulama)" yaptı. (2) İlandan yalnız 1 beceri ("Maintenance") çıktı ve profilde geçtiği için beceri puanı tam oldu — az beceri bulunan ilanda puan şişiyor. (3) İlan yıl belirtmediği için deneyim puanı tam. (4) "Eğitim: Lisans ✓" yanlış: ilan Meslek Yüksekokulu / meslek lisesi istiyor. Çözüm: beceri puanını bulunan beceri sayısıyla güven ağırlıklandırma (en az 3), alan sınıflandırıcıda "mobil teknisyen/servis" istisnası, eğitim seviyesi eşleşmesi | Yüksek |
| S-5 | 6 Ara | Üyelik sayfası ücretsiz planda "günde 2 yapay zekâ işlemi" yazıyor, sistem 5'e izin veriyor | Ödeme açılınca limitler uygulanacak; şimdilik yazı | Düşük |

## Çözüldü

(henüz yok)
