import { asc, eq, and, sql } from "drizzle-orm";
import { Check, X } from "lucide-react";
import { ExternalLinkText } from "@/components/job-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { companyEvidence, user, vote } from "@/db/schema";
import { voteStatus, VOTE_STATUS_LABEL, type VoteStatus } from "@/lib/verify-parse";
import { castVote } from "./actions";
import { VerifyButton } from "./verify-button";

const KIND_LABEL: Record<string, string> = { website: "Web sitesi", email: "E-posta", phone: "Telefon", address: "Adres", linkedin: "LinkedIn", careers: "Kariyer sayfası" };
const METHOD_LABEL: Record<string, string> = { email: "E-posta ile", ats: "Başvuru sistemi (ATS)", "kariyer.net": "kariyer.net", linkedin: "LinkedIn", site: "Firma sitesi" };
const STATUS_VARIANT: Record<VoteStatus, "ok" | "warn" | "muted"> = { verified: "ok", disputed: "warn", unverified: "muted" };

const stamp = (d: Date) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(d);
const isUrl = (v: string) => /^https?:\/\//i.test(v);

/** Ortak oyların özeti: firma listesi ve panel aynı işlevi kullanır. */
export async function voteCounts(type: "job" | "company", ids: string[]) {
  const map = new Map<string, { ok: number; wrong: number }>();
  if (!ids.length) return map;
  const rows = await db
    .select({ id: vote.targetId, value: vote.value, n: sql<number>`count(*)::int` })
    .from(vote)
    .where(and(eq(vote.targetType, type), sql`${vote.targetId} in ${ids}`, sql`${vote.value} in ('ok','wrong')`))
    .groupBy(vote.targetId, vote.value);
  for (const r of rows) {
    const c = map.get(r.id) ?? { ok: 0, wrong: 0 };
    c[r.value as "ok" | "wrong"] = r.n;
    map.set(r.id, c);
  }
  return map;
}

type Props = {
  type: "job" | "company";
  id: string;
  companyId: string | null; // kanıtların bağlı olduğu firma
  userId: string;
  admin: boolean;
  verifiedAt: Date | null;
  job?: { closedAt: Date | null; applyMethod: string | null; applyEmail: string | null };
};

export async function VerifyPanel({ type, id, companyId, userId, admin, verifiedAt, job }: Props) {
  const [evidence, counts, [mine], voters] = await Promise.all([
    companyId ? db.select().from(companyEvidence).where(eq(companyEvidence.companyId, companyId)).orderBy(asc(companyEvidence.kind), asc(companyEvidence.value)) : Promise.resolve([]),
    voteCounts(type, [id]),
    db.select({ value: vote.value }).from(vote).where(and(eq(vote.userId, userId), eq(vote.targetType, type), eq(vote.targetId, id))),
    admin ? db.select({ name: user.name, value: vote.value }).from(vote).leftJoin(user, eq(user.id, vote.userId)).where(and(eq(vote.targetType, type), eq(vote.targetId, id))).orderBy(asc(vote.createdAt)) : Promise.resolve([]),
  ]);
  const c = counts.get(id) ?? { ok: 0, wrong: 0 };
  const status = voteStatus(c.ok, c.wrong);
  const btn = (value: string, children: React.ReactNode) => (
    <form action={castVote.bind(null, type, id, value)}>
      <Button type="submit" variant={mine?.value === value ? "default" : "outline"} aria-pressed={mine?.value === value}>{children}</Button>
    </form>
  );
  return (
    <section id="dogrula" aria-labelledby="dogrula-baslik" className="grid scroll-mt-20 gap-4 border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="dogrula-baslik" className="caption-mono text-fg-muted">Doğrulama</h2>
        <Badge variant={STATUS_VARIANT[status]} data-testid="dogrulama-durum">{VOTE_STATUS_LABEL[status]}</Badge>
      </div>
      <VerifyButton type={type} id={id} label="Doğrula" />
      <p className="text-sm text-fg-muted">{verifiedAt ? `Son doğrulama: ${stamp(verifiedAt)}` : "Henüz doğrulanmadı. İlan açık mı, web sitesi, kariyer sayfası ve e-postalar kontrol edilir."}</p>

      {job && verifiedAt && (
        <dl className="grid gap-1 text-sm">
          <div className="flex gap-2"><dt className="text-fg-muted">İlan durumu:</dt><dd data-testid="ilan-durumu">{job.closedAt ? `Kapandı (${stamp(job.closedAt)})` : "Açık"}</dd></div>
          {job.applyMethod && (
            <div className="flex gap-2"><dt className="text-fg-muted">Başvuru yöntemi:</dt><dd>{METHOD_LABEL[job.applyMethod] ?? job.applyMethod}{job.applyEmail && <> · <a href={`mailto:${job.applyEmail}`} className="underline underline-offset-4">{job.applyEmail}</a></>}</dd></div>
          )}
        </dl>
      )}

      {verifiedAt && evidence.length === 0 && <p className="text-sm text-fg-muted">Kanıt bulunamadı.</p>}
      {evidence.length > 0 && (
        <ul className="grid gap-1.5 text-sm" aria-label="Kanıtlar">
          {evidence.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-fg-muted">{KIND_LABEL[e.kind] ?? e.kind}:</span>
              {isUrl(e.value) ? <ExternalLinkText url={e.value}>{e.value}</ExternalLinkText> : <span>{e.value}</span>}
              {e.sourceUrl && isUrl(e.sourceUrl) && <span className="text-xs text-fg-muted">kaynak: <ExternalLinkText url={e.sourceUrl}>{new URL(e.sourceUrl).hostname}</ExternalLinkText></span>}
              {e.verifiedAt && <time dateTime={e.verifiedAt.toISOString()} className="text-xs text-fg-muted">{stamp(e.verifiedAt)}</time>}
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-2 border-t border-line pt-3">
        <p className="text-sm">Bilgileri sen de kontrol ettin mi? Oylar herkes için ortaktır. <span className="text-fg-muted">({c.ok} doğru, {c.wrong} yanlış)</span></p>
        <div className="flex flex-wrap gap-2">
          {btn("ok", <><Check aria-hidden="true" /> {type === "job" ? "Bilgiler doğru ve ilan alakalı" : "Bilgiler doğru"}</>)}
          {btn("wrong", <><X aria-hidden="true" /> Bilgiler yanlış</>)}
          {type === "job" && btn("not_for_me", "Bana uygun değil")}
        </div>
        {type === "job" && <p className="text-xs text-fg-muted">«Bana uygun değil» yalnızca senin listeni etkiler. Her kişi tek oy kullanır; yeni oy öncekinin yerine geçer.</p>}
      </div>

      {admin && (
        <div className="grid gap-1 border-t border-line pt-3 text-sm" data-testid="oy-verenler">
          <h3 className="caption-mono text-fg-muted">Oy verenler (yalnızca yönetici)</h3>
          {voters.length === 0 ? <p className="text-fg-muted">Henüz oy yok.</p> : <ul>{voters.map((v, i) => <li key={i}>{v.name ?? "Silinmiş hesap"}: {v.value === "ok" ? "doğru" : v.value === "wrong" ? "yanlış" : "bana uygun değil"}</li>)}</ul>}
        </div>
      )}
    </section>
  );
}
