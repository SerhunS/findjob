import { ReqItem } from "@/components/req-list";
import { fmtScore } from "@/lib/score";
import type { ReqLine } from "@/lib/score-req";
import type { MatchReport } from "@/lib/score-data";

const PART_LABEL = { skills: "Beceri ve istekler", role: "Rol", experience: "Deneyim", text: "Metin benzerliği", conditions: "Koşullar", freshness: "Tazelik ve güven" } as const;

function Requirements({ lines }: { lines: ReqLine[] }) {
  if (!lines.length) return <p className="text-sm text-fg-muted">İlanda belirgin bir istek bulunamadı.</p>;
  const groups = [
    { title: "Zorunlu", items: lines.filter((l) => l.must) },
    { title: "Tercih edilen", items: lines.filter((l) => !l.must) },
  ].filter((g) => g.items.length);
  return (
    <>
      {groups.map((g) => (
        <div key={g.title} className="grid gap-1.5">
          <h4 className="text-sm font-medium">{g.title}</h4>
          <ul className="grid gap-1.5 text-sm" aria-label={`${g.title} istekler`} data-testid="match-reqs">
            {g.items.map((l) => <ReqItem key={`${l.kind}|${l.text}`} line={l} quote />)}
          </ul>
        </div>
      ))}
    </>
  );
}

/** İlan sayfasının sağ paneli: yüzde (hedef çizgisiyle), güven notu, bileşen dökümü (çubuklar), her istek için karşılıyor mu onay listesi (alıntı açılır), deneyim, koşullar. */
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
          {r.confidence === "low" && r.confidenceNote && <p className="border-l-2 border-warn pl-2 text-sm text-fg-muted" data-testid="match-confidence">{r.confidenceNote}</p>}
          <section aria-labelledby="eslesme-dokum" className="grid gap-2">
            <h3 id="eslesme-dokum" className="caption-mono text-fg-muted">Puan dökümü</h3>
            <ul className="grid gap-2 text-sm" data-testid="match-parts">
              {(Object.keys(PART_LABEL) as (keyof typeof PART_LABEL)[]).map((k) => (
                <li key={k} className="grid gap-1">
                  <div className="flex justify-between gap-3 tabular-nums"><span>{PART_LABEL[k]}</span><span>{fmtScore(r.components[k])}/{fmtScore(max[k])}</span></div>
                  <div aria-hidden="true" className="h-1.5 bg-surface-2"><div className="h-full bg-accent" style={{ width: `${max[k] ? Math.min(100, (r.components[k] / max[k]) * 100) : 0}%` }} /></div>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="eslesme-istek" className="grid gap-3">
            <h3 id="eslesme-istek" className="caption-mono text-fg-muted">İlanın istekleri</h3>
            <Requirements lines={r.requirements ?? []} />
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
          {children}
        </>
      )}
    </aside>
  );
}
