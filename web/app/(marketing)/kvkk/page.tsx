import { TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SkipLink } from "@/components/skip-link";
import { ThemeCycle } from "@/components/theme-switch";
import { Wordmark } from "@/components/wordmark";

export const metadata: Metadata = { title: "KVKK aydınlatma metni" };

const SECTIONS: [string, React.ReactNode][] = [
  ["Veri sorumlusu", <>Veri sorumlusu, siteyi işleten kişidir. Ad ve iletişim bilgisi yayına alınmadan önce buraya yazılacaktır. <em>[doldurulacak]</em></>],
  ["İşlenen veriler", <>Hesap bilgisi (ad, e-posta, şifrenin özeti), arama profili, CV gerçekleri, yüklediğin PDF, başvuru ve temas kayıtların, doğrulama oyların.</>],
  ["Amaç", <>Sana uygun ilanları göstermek, CV ve mail taslaklarını hazırlamak, başvuru ve temaslarını takip etmek, siteyi güvenli işletmek.</>],
  ["Saklama süresi", <>Verilerin hesabın açık olduğu sürece saklanır. Hesabını ve verilerini sildiğinde kişisel verilerin silinir. Ortak havuza verdiğin doğrulama oyları kimliksiz kalabilir. <em>[süre ve ayrıntı doldurulacak]</em></>],
  ["Aktarım", <>Site Vercel’de barındırılır, veritabanı Neon’dadır. Bu hizmetlerin sunucuları yurt dışında olabilir; bu nedenle verilerin yurt dışına aktarılması söz konusu olabilir. Verilerin üçüncü kişilere satılmaz veya reklam amacıyla paylaşılmaz.</>],
  ["Hakların", <>6698 sayılı KVKK’nın 11. maddesi uyarınca verilerinin işlenip işlenmediğini öğrenme, düzeltme, silme ve itiraz hakların vardır.</>],
  ["İletişim", <>Başvurularını davet eden kişiye iletebilirsin. <em>[iletişim adresi doldurulacak]</em></>],
];

export default function KvkkPage() {
  return (
    <>
      <SkipLink />
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:px-6">
        <Wordmark />
        <ThemeCycle />
      </header>
      <main id="ana-icerik" className="mx-auto max-w-3xl px-4 pb-24 pt-10 sm:px-6">
        <h1 className="h1-display"><span className="text-fg-subtle">KVKK</span> aydınlatma metni</h1>
        <p role="note" className="mt-6 flex gap-3 border border-warn p-4 text-sm text-warn">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span><strong>Taslak metin, hukuki kontrol gerekir.</strong> Bu sayfa bilgilendirme amaçlı kısa bir taslaktır; yayına alınmadan önce bir uzman tarafından gözden geçirilmelidir.</span>
        </p>
        <div className="mt-10 grid max-w-[68ch] gap-8">
          {SECTIONS.map(([t, body]) => (
            <section key={t}>
              <h2 className="mb-2 text-xl font-semibold">{t}</h2>
              <p className="text-fg-muted">{body}</p>
            </section>
          ))}
        </div>
        <p className="mt-12 text-sm"><Link href="/" className="underline underline-offset-4">Ana sayfaya dön</Link></p>
      </main>
    </>
  );
}
