import type { Metadata } from "next";
import { Plus } from "lucide-react";
import Link from "next/link";
import { ArrowLink } from "@/components/arrow-button";
import { PricingModal } from "@/components/pricing-modal";
import { SkipLink } from "@/components/skip-link";
import { ThemeToggle } from "@/components/theme-switch";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { getSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { CvMock, FiltersMock, HeroMock, MailMock, VerifyMock } from "./mocks";

export const metadata: Metadata = { title: "Davetli iş arama paneli" };

const SOURCES = ["kariyer.net", "Remotive", "Greenhouse", "Lever", "Ashby"];

const STEPS = [
  ["Davetle gir", "Davet linkinle hesabını aç. Kayıt yalnızca davetle yapılır."],
  ["Seviyeni ve alanlarını seç", "Stajyerden senior’a seviyeni, en fazla beş alanı işaretle."],
  ["İlanlara ve firmalara bak", "Sana uyan ilanlar listelenir; firmaları ortak havuzda doğrularsın."],
  ["Paketi hazırla, kendin gönder", "CV ve mail metni hazırlanır. Başvuruyu sen yaparsın, takibi panel tutar."],
] as const;

const STATS = [
  ["10", "kişilik davetli grup"],
  ["5", "alan = 5 ayrı CV"],
  ["Her gece", "ilan taraması"],
  ["0", "otomatik gönderim"],
] as const;

const FAQ = [
  ["Kimler kullanabilir?", "Davet linki alanlar. Site en fazla on kişilik kapalı bir gruba açıktır; kayıt yalnızca davetle yapılır."],
  ["Ücretli mi?", "Temel kullanım ücretsiz. Sınırsız eşleşme, ilana özel CV ve başvuru paketi için üyelik planları var; öğrencilere indirimli. Ödeme şu an kapalı, yakında açılacak."],
  ["Verilerim nerede?", "Barındırma Vercel’de, veritabanı Neon’dadır. Ayrıntılar aydınlatma metninde."],
  ["Mail benim adıma mı gider?", "Hayır. Hazırlanan mail kendi mail penceresinde açılır; göndermeden önce sen okur, düzenler ve gönderirsin."],
  ["Hesabımı nasıl silerim?", "Profil > Hesap sayfasında hesap ve veri silme bölümü yer alır. Takıldığın yerde davet eden kişiye yazabilirsin."],
] as const;

const wrap = "mx-auto max-w-6xl px-4 sm:px-6 lg:px-8";
const ink = "bg-bg text-fg";

function Feature({ id, ink: dark, label, title, desc, points, children }: { id?: string; ink?: boolean; label: string; title: string; desc: string; points: readonly (readonly [string, string])[]; children: React.ReactNode }) {
  return (
    <section id={id} data-surface={dark ? "ink" : undefined} className="border-t border-line bg-bg py-16 text-fg lg:py-28">
      <div className={wrap}>
        <p className="caption-mono text-fg-muted">{label}</p>
        <h2 className="display-l mt-4 max-w-3xl">{title}</h2>
        <p className="mt-5 max-w-xl text-lg text-fg-muted">{desc}</p>
        <div className="mt-12 grid items-start gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12">
          {children}
          <ul className="border-t border-line">
            {points.map(([t, d]) => (
              <li key={t} className="border-b border-line py-4">
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-1 text-fg-muted">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export default async function Landing() {
  const loggedIn = !!(await getSession());
  const cta = loggedIn ? { href: "/ilanlar", label: "Panele git" } : { href: "/giris", label: "Giriş yap" };
  return (
    <>
      <SkipLink />
      <header data-surface="ink" className="sticky top-0 z-40 border-b border-line bg-bg/90 text-fg backdrop-blur-md">
        <div className={cn(wrap, "flex items-center justify-between py-3 pt-[calc(0.75rem+env(safe-area-inset-top))]")}>
          <div className="flex items-center gap-10">
            <Wordmark />
            <nav aria-label="Sayfa bölümleri" className="hidden gap-6 text-sm text-fg-muted md:flex">
              <a href="#ozellikler" className="underline-offset-4 hover:text-fg hover:underline">Özellikler</a>
              <a href="#nasil" className="underline-offset-4 hover:text-fg hover:underline">Nasıl çalışır</a>
              <a href="#sorular" className="underline-offset-4 hover:text-fg hover:underline">Sorular</a>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <PricingModal variant="outline" size="sm" />
            <Link href={cta.href} className={buttonVariants({ variant: "outline", size: "sm" })}>{cta.label}</Link>
            <ThemeToggle remote={loggedIn} />
          </div>
        </div>
      </header>
      {/* Hero */}
      <section data-surface="ink" className={cn("relative overflow-hidden pb-16 lg:pb-24", ink)}>
        <div aria-hidden="true" className="bg-dots absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
        <main id="ana-icerik" className={cn(wrap, "relative mt-16 lg:mt-24")}>
          <p className="caption-mono text-fg-muted">
            <span className="text-accent" aria-hidden="true">●</span> davetli · ücretsiz · yazılım ve bilgisayar mühendisleri için
          </p>
          <h1 className="display-xl mt-6 max-w-4xl">İşi sen seç. Gerisini biz hazırlayalım.</h1>
          <p className="mt-6 max-w-xl text-lg text-fg-muted">
            Birçok kaynaktan ilanlar seviyene ve alanına göre süzülür. CV’n yalnızca kendi gerçeklerinden üretilir. Hiçbir şey senin yerine gönderilmez.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <ArrowLink href={cta.href} variant="accent">{cta.label}</ArrowLink>
            {!loggedIn && <p className="text-sm text-fg-muted">Davet linkin varsa doğrudan o linke tıkla.</p>}
          </div>
          <div className="mt-14 lg:mt-20">
            <HeroMock />
          </div>
        </main>
      </section>

      {/* Kaynaklar */}
      <section data-surface="ink" aria-label="İlan kaynakları" className={cn("border-t border-line py-10", ink)}>
        <div className={cn(wrap, "flex flex-col gap-6 md:flex-row md:items-center md:justify-between")}>
          <p className="caption-mono text-fg-muted">ilanlar bu kaynaklardan toplanır</p>
          <ul className="flex flex-wrap gap-x-10 gap-y-3 font-display text-xl font-medium tracking-tight text-fg-muted">
            {SOURCES.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </div>
      </section>

      <div id="ozellikler" className="scroll-mt-20" />
      <Feature
        label="ilanlar"
        title="Her gece taranır, seviyene göre süzülür."
        desc="Kaynakları tek tek gezmen gerekmez. Seviyeni ve alanlarını seç, panel yalnızca onlara uyan ilanları gösterir."
        points={[
          ["Seviye ve alan filtresi", "Stajyerden senior’a seviye, en fazla beş alan. İstediğin zaman değiştirirsin."],
          ["Çoklu kaynak, tek liste", "Aynı ilan farklı yerlerde çıksa da listede bir kez görürsün."],
          ["Bana uygun değil", "Beğenmediğin ilanı gizle; geri almak bir tık."],
          ["Başvurunu işaretle", "Başvurduğun ilanlar ayrı sekmede kalır, karışmaz."],
        ]}
      >
        <FiltersMock />
      </Feature>

      <Feature
        ink
        label="cv"
        title="Her alan için ayrı CV, hepsi senin gerçeklerinden."
        desc="Staj, proje ve becerilerini bir kez yazarsın. Seçtiğin her alan için o role uygun bir CV bunlardan derlenir."
        points={[
          ["5 alana kadar 5 ayrı CV", "Backend için bir, mobil için başka bir CV. Her biri kendi vurgusuyla."],
          ["Olmayan bir şey yazılmaz", "CV yalnızca senin girdiğin gerçekleri kullanır."],
          ["Düzenleme sende", "Hazır metni göndermeden önce okur, değiştirirsin."],
        ]}
      >
        <CvMock />
      </Feature>

      <Feature
        label="firma doğrulama"
        title="Firmayı bir kez doğrula, herkesin işi hafiflesin."
        desc="Hedef firmalar grup için ortak bir havuzda durur. Birinin kanıta bakıp verdiği karar diğerlerine de görünür."
        points={[
          ["Kanıta bakarak karar", "Resmi site, sicil kaydı, aktif ilan gibi bulgular firmanın yanında durur."],
          ["Ortak havuz", "Aynı firmayı herkes baştan araştırmaz."],
          ["İlanı olan ve olmayan firmalar", "İlan açmamış hedef firmalar da listede."],
        ]}
      >
        <VerifyMock />
      </Feature>

      <Feature
        ink
        label="temas ve takip"
        title="Metni hazırlarız, göndermek sende."
        desc="Mail ve başvuru metni hazır gelir, ama kendi mail penceresinde açılır. Paneli senin adına bir şey yollamaz."
        points={[
          ["Senin yerine mail göndermez", "Mail kendi hesabından, senin onayınla çıkar."],
          ["Verin yalnızca sana görünür", "Profilin, başvuruların ve temasların başkalarıyla paylaşılmaz."],
          ["Takip", "Ne zaman kime yazdığını ve ne zaman tekrar yazacağını gör."],
        ]}
      >
        <MailMock />
      </Feature>

      {/* Nasıl çalışır */}
      <section id="nasil" className="scroll-mt-20 border-t border-line bg-bg py-16 text-fg lg:py-28">
        <div className={wrap}>
          <p className="caption-mono text-fg-muted">nasıl çalışır</p>
          <h2 className="display-l mt-4 max-w-3xl">Dört adımda işin başındasın.</h2>
          <ol className="mt-12 grid gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="bg-surface p-6">
                <span className="caption-mono text-fg-muted">{i + 1}</span>
                <h3 className="mt-6 text-lg font-semibold leading-snug">{t}</h3>
                <p className="mt-2 text-fg-muted">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Sayılar */}
      <section data-surface="ink" aria-label="Kısaca" className={cn("border-t border-line py-14 lg:py-20", ink)}>
        <dl className={cn(wrap, "grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4")}>
          {STATS.map(([n, l]) => (
            <div key={l} className="border-l border-line pl-5">
              <dt className="display-m tabular">{n}</dt>
              <dd className="mt-2 text-fg-muted">{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Üyelik */}
      <section id="uyelik" aria-labelledby="h-uyelik" data-surface="ink" className={cn("scroll-mt-20 border-t border-line py-16", ink)}>
        <div className={cn(wrap, "flex flex-col gap-6 md:flex-row md:items-center md:justify-between")}>
          <div>
            <h2 id="h-uyelik" className="display-l">Üyelik</h2>
            <p className="mt-3 text-lg text-fg-muted">Ücretsiz başla, istersen Pro ile sınırları kaldır.</p>
          </div>
          <PricingModal />
        </div>
      </section>

      {/* SSS */}
      <section id="sorular" className="scroll-mt-20 border-t border-line bg-bg py-16 text-fg lg:py-28">
        <div className={cn(wrap, "grid gap-10 lg:grid-cols-[1fr_1.6fr]")}>
          <div>
            <p className="caption-mono text-fg-muted">sık sorulanlar</p>
            <h2 className="display-l mt-4">Aklındakiler.</h2>
          </div>
          <div className="border-t border-line">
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

      {/* Kapanış + altbilgi */}
      <section data-surface="ink" className={cn("relative overflow-hidden border-t border-line py-20 lg:py-32", ink)}>
        <div aria-hidden="true" className="bg-dots absolute inset-0 opacity-50 [mask-image:linear-gradient(to_top,black,transparent_80%)]" />
        <div className={cn(wrap, "relative")}>
          <h2 className="display-xl max-w-4xl">{loggedIn ? "İlanların seni bekliyor." : "Davetin varsa içeri gir."}</h2>
          <p className="mt-6 max-w-lg text-lg text-fg-muted">Ücretsiz, kapalı bir grup. İlanı sen seçersin; paneli geri kalanı hazırlar.</p>
          <div className="mt-8"><ArrowLink href={cta.href} variant="accent">{cta.label}</ArrowLink></div>
        </div>
      </section>
      <footer data-surface="ink" className={cn("overflow-hidden border-t border-line pt-10", ink)}>
        <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-4")}>
          <Wordmark />
          <nav aria-label="Altbilgi" className="flex gap-x-6 text-sm text-fg-muted">
            <Link href={cta.href} className="inline-flex min-h-11 items-center underline-offset-4 hover:text-fg hover:underline">{loggedIn ? "Panel" : "Giriş"}</Link>
            <Link href="/kvkk" className="inline-flex min-h-11 items-center underline-offset-4 hover:text-fg hover:underline">KVKK</Link>
          </nav>
        </div>
        <p aria-hidden="true" translate="no" className="label-giant mt-8 translate-y-[12%] px-4 text-center">findjob</p>
      </footer>
    </>
  );
}
