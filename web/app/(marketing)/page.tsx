import type { Metadata } from "next";
import { Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLink } from "@/components/arrow-button";
import { SectionLabel } from "@/components/section-label";
import { SkipLink } from "@/components/skip-link";
import { ThemeCycle } from "@/components/theme-switch";
import { Wordmark } from "@/components/wordmark";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Davetli iş arama paneli" };

const FLOW = [
  ["01", "İlanlar", "Sana uygun ilanlar puanlanır, en iyiden başlayarak sıralanır."],
  ["02", "Firmalar", "İlanı olan ve olmayan hedef firmalar tek havuzda."],
  ["03", "Doğrulama", "Firmayı kanıta bakarak onayla ya da ele; herkesin işi hafifler."],
  ["04", "Temas", "Hazır mail ve başvuru metni kendi mail penceresinde açılır."],
  ["05", "Takip", "Ne zaman kime yazdığını ve ne zaman tekrar yazacağını gör."],
  ["06", "Profil", "Arama tercihlerin ve CV gerçeklerin tek yerde."],
] as const;

const NOT = [
  ["Senin yerine mail göndermez", "Metni hazırlar; göndermek senin elinde. Mail kendi hesabından çıkar."],
  ["CV’ne olmayan bir şey yazmaz", "CV ve mailler yalnızca senin girdiğin gerçeklerden üretilir."],
  ["Verini başkasıyla paylaşmaz", "Profilin, başvuruların ve temasların yalnızca sana görünür."],
] as const;

const FAQ = [
  ["Kimler kullanabilir?", "Davet linki alanlar. Site en fazla beş kişilik kapalı bir gruba açıktır; kayıt yalnızca davetle yapılır."],
  ["Ücretli mi?", "Hayır. Site ücretsiz altyapıda çalışır ve ücretsiz kalacak şekilde tasarlandı."],
  ["Verilerim nerede?", "Barındırma Vercel’de, veritabanı Neon’dadır. Ayrıntılar aydınlatma metninde."],
  ["Mail benim adıma mı gider?", "Hayır. Hazırlanan mail kendi mail penceresinde açılır; göndermeden önce sen okur, düzenler ve gönderirsin."],
  ["Hesabımı nasıl silerim?", "Profil > Hesap sayfasında hesap ve veri silme bölümü yer alır. Takıldığın yerde davet eden kişiye yazabilirsin."],
] as const;

export default async function Landing() {
  if (await getSession()) redirect("/ilanlar");
  return (
    <>
      <SkipLink />
      {/* 1 · Hero (koyu) */}
      <section data-surface="ink" className="relative overflow-hidden bg-bg pb-20 text-fg lg:pb-32">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:px-6 lg:px-8">
          <Wordmark />
          <div className="flex items-center gap-2">
            <ThemeCycle />
            <Link href="/giris" className="inline-flex min-h-11 items-center px-3 text-sm font-medium underline-offset-4 hover:underline">Giriş</Link>
          </div>
        </header>
        <main id="ana-icerik" className="mx-auto mt-16 max-w-6xl px-4 sm:px-6 lg:mt-28 lg:px-8">
          <h1 className="display-xl max-w-4xl">
            İşi sen seç. <span className="text-fg-subtle">Gerisini</span> hazırlayalım.
          </h1>
          <p className="mt-8 max-w-xl text-lg text-fg-muted">Bilgisayar ve yazılım mühendisleri için davetli, ücretsiz iş arama paneli.</p>
          <div className="mt-8 flex flex-col items-start gap-4">
            <ArrowLink href="/giris">Giriş yap</ArrowLink>
            <p className="text-sm text-fg-muted">Davet linkin varsa doğrudan o linke tıkla.</p>
          </div>
          <p className="caption-mono mt-16 text-fg-muted">
            <span className="text-accent" aria-hidden="true">●</span> 6 adım · davetli · ücretsiz
          </p>
        </main>
        <span aria-hidden="true" className="label-giant pointer-events-none absolute -right-6 bottom-0 hidden lg:block">/ FINDJOB</span>
      </section>

      {/* 2 · Nasıl çalışır (açık) */}
      <section className="relative overflow-hidden border-b border-line py-16 lg:py-32">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:pl-40 lg:pr-8">
          <SectionLabel>AKIŞ</SectionLabel>
          <h2 className="display-l mb-10 max-w-3xl"><span className="text-fg-subtle">Nasıl</span> çalışır</h2>
          <ol className="border-t border-line">
            {FLOW.map(([n, t, d]) => (
              <li key={n} className="grid grid-cols-[3rem_1fr] gap-x-4 border-b border-line py-5 sm:grid-cols-[4rem_12rem_1fr]">
                <span className="caption-mono pt-1 text-fg-muted">{n}</span>
                <h3 className="text-lg font-semibold">{t}</h3>
                <p className="col-start-2 text-fg-muted sm:col-start-3">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 3 · Ne yapmaz (koyu) */}
      <section data-surface="ink" className="bg-bg py-16 text-fg lg:py-32">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="display-l mb-10 max-w-3xl"><span className="text-fg-subtle">Ne</span> yapmaz</h2>
          <ul className="grid gap-px border border-line bg-line md:grid-cols-3">
            {NOT.map(([t, d]) => (
              <li key={t} className="bg-bg p-6">
                <h3 className="mb-2 text-lg font-semibold">{t}</h3>
                <p className="text-fg-muted">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 4 · SSS (açık) */}
      <section className="relative overflow-hidden py-16 lg:py-32">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:pl-40 lg:pr-8">
          <SectionLabel>SORULAR</SectionLabel>
          <h2 className="display-l mb-10"><span className="text-fg-subtle">Sık</span> sorulanlar</h2>
          <div className="max-w-3xl border-t border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group border-b border-line">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-medium [&::-webkit-details-marker]:hidden">
                  {q}
                  <Plus className="size-5 shrink-0 transition-transform group-open:rotate-45" aria-hidden="true" />
                </summary>
                <p className="pb-5 pr-8 text-fg-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 5 · Altbilgi (koyu) */}
      <footer data-surface="ink" className="overflow-hidden bg-bg px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-16 text-fg sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <p className="display-xl" translate="no" aria-hidden="true">findjob<span className="text-accent">.</span></p>
          <nav aria-label="Altbilgi" className="mt-10 flex flex-wrap gap-x-6 text-sm text-fg-muted">
            <Link href="/giris" className="inline-flex min-h-11 items-center underline-offset-4 hover:text-fg hover:underline">Giriş</Link>
            <Link href="/kvkk" className="inline-flex min-h-11 items-center underline-offset-4 hover:text-fg hover:underline">KVKK</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
