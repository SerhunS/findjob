import { Badge } from "@/components/ui/badge";
import { fmtScore } from "@/lib/score";
import type { MatchReport } from "@/lib/score-data";

const PART_LABEL = { skills: "Beceri", role: "Rol", experience: "Deneyim", text: "Metin benzerliği", conditions: "Koşullar", freshness: "Tazelik ve güven" } as const;

function Skills({ title, have, lack }: { title: string; have: string[]; lack: string[] }) {
  if (!have.length && !lack.length) return null;
  return (
    <div className="grid gap-1.5">
      <h3 className="text-sm font-medium">{title}</h3>
      {have.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${title}: sende olanlar`} data-testid="beceri-var">
          {have.map((s) => (
            <li key={s}><Badge variant="ok"><span aria-hidden="true">✓</span> {s}<span className="sr-only"> var</span></Badge></li>
          ))}
        </ul>
      )}
      {lack.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${title}: eksik olanlar`} data-testid="beceri-eksik">
          {lack.map((s) => (
            <li key={s}><Badge variant="bad"><span aria-hidden="true">✗</span> {s}<span className="sr-only"> eksik</span></Badge></li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** İlan sayfasının sağ paneli: yüzde (hedef çizgisiyle), var/eksik beceriler, deneyim, koşullar, bileşen dökümü. */
export function MatchReportPanel({ report, children }: { report: MatchReport; children?: React.ReactNode }) {
  const { result: r, percent, target, max, excluded } = report;
  return (
    <aside aria-labelledby="eslesme-b" data-testid="match-report" className="grid content-start gap-4 border border-line bg-surface p-4 lg:sticky lg:top-4">
      <h2 id="eslesme-b" className="caption-mono text-fg-muted">Eşleşme raporu</h2>
      {!r || percent === null ? (
        <p className="text-sm" data-testid="match-excluded">{excluded === "closed" ? "Bu ilan kapandığı için puanlanmadı." : "Bu ilan seçtiğin deneyim seviyesinden çok uzak olduğu için puanlanmadı."}</p>
      ) : (
        <>
          <div className="grid gap-2">
            <p className="text-3xl font-semibold tabular-nums" data-testid="match-percent">%{percent}</p>
            <div role="img" aria-label={`Eşleşme yüzde ${percent}, hedef yüzde ${target}`} className="relative h-2 bg-surface-2">
              <div className="h-full bg-accent" style={{ width: `${percent}%` }} />
              <span aria-hidden="true" className="absolute -inset-y-1 w-0.5 bg-fg" style={{ left: `${target}%` }} />
            </div>
            <p className="text-sm text-fg-muted">{percent >= target ? `Hedefin (%${target}) üzerinde.` : `Hedefe (%${target}) ${target - percent} puan var.`}</p>
          </div>
          <section aria-labelledby="eslesme-beceri" className="grid gap-3">
            <h3 id="eslesme-beceri" className="caption-mono text-fg-muted">Beceriler</h3>
            <Skills title="Gerekli" have={r.matched.required} lack={r.missing.required} />
            <Skills title="Tercih edilen" have={r.matched.preferred} lack={r.missing.preferred} />
            {!r.matched.required.length && !r.missing.required.length && !r.matched.preferred.length && !r.missing.preferred.length && <p className="text-sm text-fg-muted">İlanda tanınan bir beceri yok.</p>}
          </section>
          <p className="text-sm" data-testid="match-experience">
            <strong>Deneyim:</strong> {fmtScore(r.experience.userYears)} yıl{r.experience.estimated ? " (seviyenden tahmin)" : ""}
            {r.experience.requiredYears ? `; ilan en az ${r.experience.requiredYears} yıl istiyor.` : "; ilan yıl belirtmiyor."}
          </p>
          {r.conditions.length > 0 && (
            <section aria-labelledby="eslesme-kosul" className="grid gap-1.5">
              <h3 id="eslesme-kosul" className="caption-mono text-fg-muted">Koşullar</h3>
              <ul className="grid gap-1 text-sm" data-testid="match-conditions">
                {r.conditions.map((c) => (
                  <li key={c.label}>
                    <span aria-hidden="true">{c.ok ? "✓" : "✗"}</span> {c.label}
                    <span className="sr-only">{c.ok ? " uygun" : " uygun değil"}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer text-fg-muted">Puan dökümü</summary>
            <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 tabular-nums">
              {(Object.keys(PART_LABEL) as (keyof typeof PART_LABEL)[]).map((k) => (
                <div key={k} className="contents">
                  <dt>{PART_LABEL[k]}</dt>
                  <dd>{fmtScore(r.components[k])}/{fmtScore(max[k])}</dd>
                </div>
              ))}
            </dl>
          </details>
          {children}
        </>
      )}
    </aside>
  );
}
