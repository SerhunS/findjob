import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { deleteDocument } from "./actions";
import { docHref } from "@/components/apply-docs";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { document, job } from "@/db/schema";
import { requireSession } from "@/lib/session";
import { dateTR } from "@/lib/utils";

export const metadata: Metadata = { title: "Belgeler" };

const KIND: Record<string, string> = { cv_pdf: "CV (PDF)", cv_docx: "CV (Word)", mail: "Başvuru maili", uploaded_cv: "Yüklenen CV" };

export default async function BelgelerPage() {
  const { user } = await requireSession();
  const docs = await db
    .select({ id: document.id, kind: document.kind, filename: document.filename, createdAt: document.createdAt, jobId: document.jobId, jobTitle: job.title })
    .from(document)
    .leftJoin(job, eq(job.id, document.jobId))
    .where(eq(document.userId, user.id))
    .orderBy(desc(document.createdAt));
  if (!docs.length)
    return (
      <EmptyState icon={<FileText />} title="Henüz belge yok.">
        Yüklediğin CV ve ilanlar için oluşturduğun başvuru belgeleri burada listelenir.
      </EmptyState>
    );
  return (
    <ul className="grid gap-2" aria-label="Belgeler">
      {docs.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 border border-line bg-surface p-3" data-testid="belge">
          <div className="grid min-w-0 gap-0.5">
            <p className="break-words font-medium">{d.filename}</p>
            <p className="text-sm text-fg-muted">
              {KIND[d.kind]} · {dateTR(d.createdAt)}
              {d.jobId && d.jobTitle && (
                <>
                  {" · "}
                  <Link href={`/ilanlar/${encodeURIComponent(d.jobId)}`} className="underline underline-offset-4">{d.jobTitle}</Link>
                </>
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={docHref(d.id)} download>İndir</a>
            </Button>
            <form action={deleteDocument.bind(null, d.id)}>
              <Button type="submit" variant="destructive" size="sm" aria-label={`Sil: ${d.filename}`}>Sil</Button>
            </form>
          </div>
        </li>
      ))}
    </ul>
  );
}
