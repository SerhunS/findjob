import { Download } from "lucide-react";
import { giveUp, markApplied, setApplicationStatus } from "@/app/(app)/ilanlar/actions";
import { APP_STATUS_LABEL } from "@/components/job-card";
import { Button } from "@/components/ui/button";
import { buildMailto, detectApply, mailSubject } from "@/lib/apply";
import { detectLang } from "@/lib/cv-doc";

export type DocMeta = { id: string; kind: string; filename: string; body: string | null };
type JobLite = { id: string; title: string; source: string; url: string; description: string | null };

const KIND_LABEL: Record<string, string> = { cv_pdf: "CV (PDF)", cv_docx: "CV (Word)", mail: "Mail metni", uploaded_cv: "Yüklenen CV" };
export const docHref = (id: string) => `/api/belgeler/${id}`;

/** İndirme bağlantıları (CV PDF/Word). */
export function DocLinks({ docs }: { docs: DocMeta[] }) {
  const files = docs.filter((d) => d.kind !== "mail");
  if (!files.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Belgeler">
      {files.map((d) => (
        <li key={d.id}>
          <Button asChild variant="outline" size="sm">
            <a href={docHref(d.id)} download>
              <Download aria-hidden="true" />
              {KIND_LABEL[d.kind] ?? d.filename}
            </a>
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function MailPreview({ docs }: { docs: DocMeta[] }) {
  const m = docs.find((d) => d.kind === "mail");
  if (!m?.body) return null;
  return (
    <details className="border border-line bg-surface-2 p-3">
      <summary className="min-h-9 cursor-pointer text-sm font-medium">Başvuru maili metni</summary>
      <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-sm leading-relaxed" data-testid="mail-text">{m.body}</pre>
    </details>
  );
}

/** "Nasıl başvurulur": mail biliniyorsa mailto, değilse ilanın kendi sayfası; sonra Başvurdum / Vazgeçtim. */
export function ApplyBox({ job, emails, docs, status }: { job: JobLite; emails: string[]; docs: DocMeta[]; status: string | null }) {
  const method = detectApply({ source: job.source, url: job.url, description: job.description, evidenceEmails: emails });
  const lang = detectLang(`${job.title}\n${job.description ?? ""}`);
  const body = docs.find((d) => d.kind === "mail")?.body ?? "";
  const safeUrl = method.kind === "link" && /^https?:\/\//i.test(method.url) ? method.url : undefined;
  return (
    <section aria-label="Nasıl başvurulur" className="grid gap-3 border border-line bg-surface p-4" data-testid="apply-box">
      <h3 className="caption-mono text-fg-muted">Nasıl başvurulur</h3>
      {method.kind === "mail" ? (
        <>
          <p className="text-sm">Bu ilana mail ile başvurabilirsin: <span className="font-medium">{method.to}</span></p>
          <div>
            <Button asChild size="sm">
              <a href={buildMailto(method.to, mailSubject(lang, job.title), body)}>Mail uygulamasında aç</a>
            </Button>
          </div>
          <p className="text-sm text-fg-muted">CV&apos;yi ekle: indir. Tarayıcı mail uygulamasına dosya ekleyemez, bu yüzden CV&apos;yi kendin eklemelisin.</p>
          <DocLinks docs={docs} />
          {!docs.some((d) => d.kind !== "mail") && <p className="text-sm text-fg-muted">CV için önce belgeleri oluştur.</p>}
        </>
      ) : (
        <>
          <p className="text-sm">Başvuru, ilanın kendi sayfasından yapılıyor ({method.label}).</p>
          <div>
            <Button asChild size="sm">
              <a href={safeUrl} target="_blank" rel="noopener noreferrer">Başvuru sayfasını aç: {method.label}</a>
            </Button>
          </div>
          <DocLinks docs={docs} />
        </>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {(!status || status === "prepared") && (
          <form action={markApplied.bind(null, job.id)}>
            <Button type="submit" size="sm" variant="outline">Başvurdum</Button>
          </form>
        )}
        {status === "prepared" && (
          <form action={giveUp.bind(null, job.id)}>
            <Button type="submit" size="sm" variant="outline">Vazgeçtim</Button>
          </form>
        )}
        {status && status !== "prepared" && (
          <form action={setApplicationStatus.bind(null, job.id)} className="flex flex-wrap items-center gap-2">
            <label htmlFor={`st-${job.id}`} className="text-sm text-fg-muted">Durum</label>
            <select id={`st-${job.id}`} name="status" defaultValue={status} className="h-9 rounded-sm border border-control bg-surface px-2 text-sm">
              {Object.entries(APP_STATUS_LABEL).filter(([k]) => k !== "prepared").map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <Button type="submit" size="sm" variant="outline">Güncelle</Button>
          </form>
        )}
      </div>
    </section>
  );
}
