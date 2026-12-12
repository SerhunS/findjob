import "@fontsource-variable/bodoni-moda/opsz.css";
import type { Metadata } from "next";
import { Plus } from "lucide-react";
import Link from "next/link";
import { ArrowLink } from "@/components/arrow-button";
import { PricingModal } from "@/components/pricing-modal";
import { SkipLink } from "@/components/skip-link";
import { ThemeToggle } from "@/components/theme-switch";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { ChairStage } from "@/components/landing/chair-stage";
import { FieldPicker } from "@/components/landing/field-picker";
import { Mark } from "@/components/landing/mark";
import { MAX_USERS } from "@/lib/constants";
import { landingStats } from "@/lib/landing-stats";
import { getSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { CvMock, FiltersMock, MailMock, VerifyMock } from "./mocks";

export const metadata: Metadata = { title: "Davetli iş arama paneli" };

const SOURCES = ["kariyer.net", "Remotive", "Greenhouse", "Lever", "Ashby"];

const STEPS = [
  ["Davetle gir", "Davet linkinle hesabını aç. Kayıt yalnızca davetle yapılır."],
  ["Seviyeni ve alanlarını seç", "Stajyerden senior’a seviyeni, en fazla beş alanı işaretle."],
  ["İlanlara ve firmalara bak", "Sana uyan ilanlar listelenir; firmaları ortak havuzda doğrularsın."],
  ["Paketi hazırla, kendin gönder", "CV ve mail metni hazırlanır. Başvuruyu sen yaparsın, takibi panel tutar."],
] as const;

const STATS = [
  [String(MAX_USERS), "kişilik davetli grup"],
  ["5", "alan = 5 ayrı CV"],
  ["Her gece", "ilan taraması"],
  ["0", "otomatik gönderim"],
] as const;

const FAQ = [
  ["Kimler kullanabilir?", `Davet linki alanlar. Site en fazla ${MAX_USERS} kişilik kapalı bir gruba açıktır; kayıt yalnızca davetle yapılır.`],
  ["Ücretli mi?", "Temel kullanım ücretsiz. Sınırsız eşleşme, ilana özel CV ve başvuru paketi için üyelik planları var; öğrencilere indirimli. Ödeme şu an kapalı, yakında açılacak."],
  ["Verilerim nerede?", "Barındırma Vercel’de, veritabanı Neon’dadır. Ayrıntılar aydınlatma metninde."],
  ["Mail benim adıma mı gider?", "Hayır. Hazırlanan mail kendi mail penceresinde açılır; göndermeden önce sen okur, düzenler ve gönderirsin."],
  ["Hesabımı nasıl silerim?", "Profil > Hesap sayfasında hesap ve veri silme bölümü yer alır. Takıldığın yerde davet eden kişiye yazabilirsin."],
] as const;

const wrap = "mx-auto max-w-6xl px-4 sm:px-6 lg:px-8";
const wide = "px-4 sm:px-6 lg:px-[3.2vw]";

const MANIFESTO =
  "İş aramak tam zamanlı bir işe döndü: on site, yüz sekme, her sabah aynı ilanlar. findjob bu kısmı senin yerine yapar. Sen yalnızca hangisine başvuracağını seçersin.";

function Feature({ id, title, desc, points, children }: { id?: string; title: string; desc: string; points: readonly (readonly [string, string])[]; children: React.ReactNode }) {
  return (
    <section id={id} className="border-t border-line bg-bg py-16 text-fg lg:py-28">
      <div className={wrap}>
        <h2 className="display-serif max-w-3xl">{title}</h2>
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
  const [session, stats] = await Promise.all([getSession(), landingStats()]);
  const loggedIn = !!session;
  const cta = loggedIn ? { href: "/ilanlar", label: "Panele git" } : { href: "/giris", label: "Giriş yap" };
  const fields = stats ? [...stats.byField].sort((a, b) => b.count - a.count).slice(0, 6) : [];
  const showCounts = !!stats && stats.open > 0;
  const n = (v: number) => v.toLocaleString("tr-TR");
  return (
    <>
      <SkipLink />
      <header className="on-brand sticky top-0 z-40 border-b border-line">
        <div className={cn(wide, "flex items-center justify-between gap-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top))]")}>
          <div className="flex items-center gap-10">
            <span className="flex items-center gap-2.5">
              <Mark animate className="size-10" />
              <Wordmark className="font-serif text-2xl font-semibold tracking-[-0.02em]" />
            </span>
            <nav aria-label="Sayfa bölümleri" className="hidden gap-6 text-sm font-medium md:flex">
              <a href="#ozellikler" className="underline-offset-4 hover:underline">Özellikler</a>
              <a href="#nasil" className="underline-offset-4 hover:underline">Nasıl çalışır</a>
              <a href="#sorular" className="underline-offset-4 hover:underline">Sorular</a>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <PricingModal variant="outline" size="sm" />
            <Link href={cta.href} className={buttonVariants({ size: "sm" })}>{cta.label}</Link>
            <ThemeToggle remote={loggedIn} />
          </div>
        </div>
      </header>

      <main id="ana-icerik">
        {/* Hero: sarı bant, dev marka yazısı ve önünde 3D boş koltuk */}
        <section className="on-brand relative flex flex-col overflow-hidden lg:min-h-[max(720px,calc(100svh-4.5rem))]">
          <div className={cn(wide, "relative z-20 flex justify-between gap-6 pt-6 text-sm")}>
            <dl className="grid grid-cols-[auto_auto] content-start gap-x-4 gap-y-1">
              <dt className="text-fg-muted">Kimin için</dt>
              <dd className="font-semibold">Yazılım ve bilgisayar mühendisleri</dd>
              <dt className="text-fg-muted">Erişim</dt>
              <dd className="font-semibold">Davetli, en çok {MAX_USERS} üye</dd>
            </dl>
            <p className="text-right">
              {showCounts ? (
                <>
                  <span className="tabular block font-serif text-5xl font-semibold leading-none lg:text-6xl">{n(stats.open)}</span>
                  açık ilan, {n(stats.firms)} firma
                </>
              ) : (
                <>
                  <span className="block font-serif text-4xl font-semibold leading-none">Her gece</span>
                  ilan taraması
                </>
              )}
            </p>
          </div>

          <p aria-hidden="true" translate="no" className="wordmark-giant fj-rise relative z-0 mt-6 text-center lg:absolute lg:inset-x-0 lg:top-[clamp(120px,19vh,210px)] lg:mt-0">
            findjob
          </p>
          <ChairStage className="relative z-10 mx-auto -mt-[16vw] h-[min(96vw,600px)] w-full max-w-[760px] lg:absolute lg:bottom-0 lg:left-1/2 lg:mt-0 lg:h-[min(76%,740px)] lg:w-[min(780px,58vw)] lg:-translate-x-1/2" />

          <div className={cn(wide, "pointer-events-none relative z-20 mt-6 grid gap-8 pb-10 lg:mt-auto lg:grid-cols-2 lg:items-end lg:pb-12 [&>*]:pointer-events-auto")}>
            <div className="max-w-[27rem]">
              <h1 className="font-serif text-[clamp(1.9rem,1.4rem+1.6vw,2.6rem)] font-semibold leading-[1.05] tracking-[-0.015em]">İşi sen seç. İlanı ve firmayı biz bulalım.</h1>
              <p className="mt-4 text-base">Birçok kaynaktan ilanlar seviyene ve alanına göre süzülür. CV’n yalnızca kendi gerçeklerinden üretilir. Hiçbir şey senin yerine gönderilmez.</p>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                <ArrowLink href={cta.href}>{cta.label}</ArrowLink>
                {!loggedIn && <p className="text-sm">Davet linkin varsa doğrudan o linke tıkla.</p>}
              </div>
            </div>
            {fields.length > 0 && (
              <div className="lg:ml-auto lg:max-w-[24rem]">
                <FieldPicker fields={fields} showCounts={showCounts} />
              </div>
            )}
          </div>
        </section>

        {/* Kaynaklar */}
        <section aria-label="İlan kaynakları" className="border-t border-line bg-bg py-10 text-fg">
          <div className={cn(wrap, "flex flex-col gap-6 md:flex-row md:items-center md:justify-between")}>
            <p className="text-fg-muted">İlanlar bu kaynaklardan toplanır</p>
            <ul className="flex flex-wrap gap-x-10 gap-y-3 font-serif text-xl font-semibold">
              {SOURCES.map((s) => <li key={s}>{s}</li>)}
            </ul>
          </div>
        </section>

        {/* Manifesto */}
        <section aria-label="Neden findjob" className="border-t border-line bg-bg py-20 text-fg lg:py-32">
          <div className={wrap}>
            <p className="fj-words max-w-[27ch] font-serif text-[clamp(1.9rem,1rem+3.6vw,4.25rem)] font-medium leading-[1.1] tracking-[-0.015em]">
              {MANIFESTO.split(" ").map((w, i) => <span key={i}>{w} </span>)}
            </p>
          </div>
        </section>

        <div id="ozellikler" className="scroll-mt-20" />
        <Feature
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
          title="Metni hazırlarız, göndermek sende."
          desc="Mail ve başvuru metni hazır gelir, ama kendi mail penceresinde açılır. Panel senin adına bir şey yollamaz."
          points={[
            ["Senin yerine mail göndermez", "Mail kendi hesabından, senin onayınla çıkar."],
            ["Verin yalnızca sana görünür", "Profilin, başvuruların ve temasların başkalarıyla paylaşılmaz."],
            ["Takip", "Ne zaman kime yazdığını ve ne zaman tekrar yazacağını gör."],
          ]}
        >
          <MailMock />
        </Feature>

        {/* Nasıl çalışır: gerçek bir sıra, adımlar tek çizgi üzerinde */}
        <section id="nasil" className="scroll-mt-20 border-t border-line bg-surface py-16 text-fg lg:py-28">
          <div className={wrap}>
            <h2 className="display-serif max-w-3xl">Dört adımda işin başındasın.</h2>
            <ol className="relative mt-12 grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-8 lg:before:absolute lg:before:inset-x-0 lg:before:top-[9px] lg:before:h-0.5 lg:before:bg-fg">
              {STEPS.map(([t, d]) => (
                <li key={t} className="relative pl-9 lg:pl-0 lg:pt-12">
                  <span aria-hidden="true" className="absolute left-0 top-1 size-5 rounded-full border-2 border-fg bg-surface lg:top-0" />
                  <h3 className="font-serif text-2xl font-semibold leading-tight">{t}</h3>
                  <p className="mt-2 text-fg-muted">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Sayılar */}
        <section aria-label="Kısaca" className="border-t border-line bg-bg py-14 text-fg lg:py-20">
          <dl className={cn(wrap, "grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4")}>
            {STATS.map(([v, l]) => (
              <div key={l} className="border-l border-line pl-5">
                <dt className="tabular font-serif text-[clamp(2rem,1.2rem+2.4vw,3.25rem)] font-semibold leading-none">{v}</dt>
                <dd className="mt-2 text-fg-muted">{l}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Üyelik */}
        <section id="uyelik" aria-labelledby="h-uyelik" className="scroll-mt-20 border-t border-line bg-bg py-16 text-fg">
          <div className={cn(wrap, "flex flex-col gap-6 md:flex-row md:items-center md:justify-between")}>
            <div>
              <h2 id="h-uyelik" className="display-serif">Üyelik</h2>
              <p className="mt-3 text-lg text-fg-muted">Ücretsiz başla, istersen Pro ile sınırları kaldır.</p>
            </div>
            <PricingModal />
          </div>
        </section>

        {/* SSS */}
        <section id="sorular" className="scroll-mt-20 border-t border-line bg-bg py-16 text-fg lg:py-28">
          <div className={cn(wrap, "grid gap-10 lg:grid-cols-[1fr_1.6fr]")}>
            <h2 className="display-serif">Sık sorulanlar</h2>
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
      </main>

      {/* Kapanış + altbilgi: sarı bant */}
      <footer className="on-brand overflow-hidden pt-16 lg:pt-24">
        <div className={cn(wide, "grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end")}>
          <div>
            <h2 className="display-serif max-w-2xl">{loggedIn ? "İlanların seni bekliyor." : "Davetin varsa içeri gir."}</h2>
            <p className="mt-5 max-w-lg text-lg">Kapalı bir grup. İlanı sen seçersin; panel geri kalanı hazırlar.</p>
            <div className="mt-7"><ArrowLink href={cta.href}>{cta.label}</ArrowLink></div>
          </div>
          <nav aria-label="Altbilgi" className="flex flex-wrap items-center gap-x-6 lg:justify-end">
            <Wordmark className="mr-auto font-serif text-2xl font-semibold tracking-[-0.02em] lg:mr-4" />
            <Link href={cta.href} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{loggedIn ? "Panel" : "Giriş"}</Link>
            <Link href="/kvkk" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">KVKK</Link>
          </nav>
        </div>
        <div className="relative mt-10">
          <span aria-hidden="true" className="absolute bottom-[18%] left-4 hidden font-serif text-3xl font-semibold [writing-mode:vertical-rl] rotate-180 lg:left-[3.2vw] lg:block">2026</span>
          <p aria-hidden="true" translate="no" className="wordmark-giant translate-y-[10%] text-center">findjob</p>
        </div>
      </footer>
    </>
  );
}
