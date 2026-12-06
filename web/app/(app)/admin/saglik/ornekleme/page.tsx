import type { Metadata } from "next";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { ColHead, DataTable } from "@/components/admin/health-ui";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db";
import { KIND_RE, SAMPLE_SIZE } from "@/lib/health";
import { SENIORITY, UNKNOWN_SENIORITY_LABEL } from "@/lib/taxonomy";
import { labelAction } from "./actions";

export const metadata: Metadata = { title: "Doğruluk örneklemi" };
export const dynamic = "force-dynamic";

const BATCH = 10;
const OPTIONS = [...SENIORITY, { id: "unknown", label: UNKNOWN_SENIORITY_LABEL }];

type Row = { id: string; title: string; company_name: string | null; location: string | null; seniority: string; places: string; url: string };

export default async function OrneklemePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind: k } = await searchParams;
  const kind = k && KIND_RE.test(k) ? k : "location";
  const isLoc = kind === "location";
  const src = kind.split(":")[1];
  // Seviye türünde yalnız o kaynaktan çözülmüş ilanlar; "yok" = kaynağı kayıtsız. Sıra: md5(id) -> kararlı, rastgele görünümlü (her etiketten sonra liste karışmaz).
  const where = isLoc ? sql`location is not null` : src === "yok" ? sql`seniority_source is null` : sql`seniority_source = ${src}`;
  const [{ labeled }] = (await db.execute(sql`select count(*) labeled from seniority_label where kind = ${kind}`)) as unknown as { labeled: number }[];
  const done = Number(labeled);
  const rows = done >= SAMPLE_SIZE ? [] : ((await db.execute(sql`select id, title, company_name, location, seniority, array_to_string(places, ', ') as places, url from job
    where closed_at is null and ${where} and not exists (select 1 from seniority_label l where l.kind = ${kind} and l.job_id = job.id)
    order by md5(id) limit ${Math.min(BATCH, SAMPLE_SIZE - done)}`)) as unknown as Row[]);

  return (
    <>
      <PageHeader section="ADMİN" lead="Doğruluk" title="örneklemi" meta={`${done}/${SAMPLE_SIZE} etiketlendi`} />
      <div className="mx-auto grid max-w-5xl min-w-0 grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <AdminTabs />
        <p className="text-sm text-fg-muted">
          {isLoc
            ? "Sistemin çözdüğü konum kodlarını ilanın özgün konum metniyle karşılaştır. Doğruysa olduğu gibi kaydet; yanlışsa doğru kodu yaz (ör. TR-35, DE-berlin; birden çoksa virgülle)."
            : `Sistemin bulduğu seviyeyi ilan başlığına bakarak doğrula (seviye kaynağı: ${src}). Doğruysa olduğu gibi kaydet; yanlışsa doğrusunu seç.`}{" "}
          Her tür için {SAMPLE_SIZE} ilan etiketlenir; sonuçlar Sağlık sayfasındaki Doğruluk bölümüne yansır.
        </p>
        <nav aria-label="Örneklem türü" className="flex flex-wrap gap-2 text-sm">
          <Link className="underline underline-offset-4" href="/admin/saglik">← Sağlık sayfası</Link>
        </nav>
        {rows.length === 0 ? (
          <p className="text-sm" data-testid="ornek-bos">{done >= SAMPLE_SIZE ? "Örneklem tamamlandı." : "Etiketlenecek ilan kalmadı."}</p>
        ) : (
          <DataTable caption="Etiketlenecek ilanlar" min="40rem" head={<><ColHead label="İlan" />{isLoc && <ColHead label="Konum metni" />}<ColHead label={isLoc ? "Sistemin konum kodları" : "Sistemin seviyesi"} /><ColHead label="Doğru değer" /></>}>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0 align-top" data-testid="ornek-satir">
                <th scope="row" className="px-3 py-2 font-normal"><a className="underline underline-offset-4" href={r.url} target="_blank" rel="noreferrer">{r.title}<span className="sr-only"> (yeni sekmede açılır)</span></a><div className="text-xs text-fg-muted">{r.company_name}</div></th>
                {isLoc && <td className="px-3 py-2">{r.location}</td>}
                <td className="px-3 py-2">{isLoc ? r.places || "—" : OPTIONS.find((o) => o.id === r.seniority)?.label ?? r.seniority}</td>
                <td className="px-3 py-2">
                  <form action={labelAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="kind" value={kind} />
                    <input type="hidden" name="jobId" value={r.id} />
                    {isLoc ? (
                      <input name="actual" defaultValue={r.places} aria-label={`Doğru konum kodu: ${r.title}`} className="min-h-11 w-40 border border-control bg-surface px-2 text-sm" required />
                    ) : (
                      <select name="actual" defaultValue={r.seniority} aria-label={`Doğru seviye: ${r.title}`} className="min-h-11 border border-control bg-surface px-2 text-sm">
                        {OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                    )}
                    <button type="submit" className="min-h-11 border border-line-strong px-3 text-sm hover:bg-surface-2">Kaydet<span className="sr-only">: {r.title}</span></button>
                  </form>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </div>
    </>
  );
}
