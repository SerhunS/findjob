import { DocLinks, MailPreview, type DocMeta } from "@/components/apply-docs";
import { GenerateGeneralButton } from "@/components/generate-general-button";
import { Button } from "@/components/ui/button";
import { companyLabel } from "@/lib/company-name";
import { buildMailto } from "@/lib/apply";
import { companyLang, generalSubject, pickGeneralEmail } from "@/lib/general-mail";

type Co = { id: string; name: string; displayName?: string | null; country: string | null; website: string | null; verifiedAt: Date | null };
const safe = (u: string) => (/^https?:\/\//i.test(u) ? u : undefined);

/** "Genel başvuru": ilan olmasa da firmaya. Kariyer sayfası bağlantısı ve/veya genel e-postaya CV ekli mail; kanıt yoksa önce doğrulama. */
export function GeneralApplyBox({ company, emails, careers, docs }: { company: Co; emails: string[]; careers: string[]; docs: DocMeta[] }) {
  const to = pickGeneralEmail(emails);
  const career = careers.map(safe).find(Boolean);
  const cvPdf = docs.find((d) => d.kind === "cv_pdf");
  const mail = docs.find((d) => d.kind === "mail")?.body ?? "";
  const lang = companyLang({ country: company.country, website: company.website, emails });
  const subject = generalSubject(lang, companyLabel(company));
  return (
    <section aria-label="Genel başvuru" className="grid gap-3 border border-line bg-surface p-4" data-testid="general-apply">
      <h3 className="caption-mono text-fg-muted">Genel başvuru</h3>
      {!to && !career && (
        company.verifiedAt ? (
          <p className="text-sm text-fg-muted">Doğrulamada bu firma için kariyer sayfası ya da e-posta bulunamadı.</p>
        ) : (
          <p className="text-sm">
            <strong>Önce doğrula:</strong> <span className="text-fg-muted">kariyer sayfası ve e-postayı bulmak için </span>
            <a href="#dogrula" className="underline underline-offset-4">Doğrulama bölümünde</a> <span className="text-fg-muted">&quot;Doğrula&quot; düğmesine bas.</span>
          </p>
        )
      )}
      {career && (
        <div className="grid gap-1.5">
          <p className="text-sm text-fg-muted">Firmanın kariyer sayfasından başvurabilirsin.</p>
          <div>
            <Button asChild size="sm" variant={to ? "outline" : "default"}>
              <a href={career} target="_blank" rel="noopener noreferrer">Kariyer sayfasını aç (yeni sekme)</a>
            </Button>
          </div>
        </div>
      )}
      {to && (
        <div className="grid gap-3">
          <p className="text-sm">
            Genel başvuru e-postası: <span className="font-medium">{to}</span>
            <span className="text-fg-muted"> · profilindeki alanlara göre en uygun CV ve kısa bir mail hazırlanır.</span>
          </p>
          <div><GenerateGeneralButton companyId={company.id} again={docs.some((d) => d.kind === "cv_pdf")} /></div>
          {cvPdf && mail && (
            <>
              <MailPreview docs={docs} />
              <div>
                <Button asChild size="sm">
                  <a href={buildMailto(to, subject, mail)}>Mail uygulamasında aç</a>
                </Button>
              </div>
              <p className="text-sm text-fg-muted">CV&apos;yi ekle: indir. Tarayıcı mail uygulamasına dosya ekleyemez, bu yüzden CV&apos;yi kendin eklemelisin.</p>
            </>
          )}
          <DocLinks docs={docs} />
        </div>
      )}
    </section>
  );
}
