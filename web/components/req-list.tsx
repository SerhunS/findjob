import type { ReqLine, ReqStatus } from "@/lib/score-req";

const MARK: Record<ReqStatus, { icon: string; sr: string; cls: string }> = {
  ok: { icon: "✓", sr: "karşılıyor", cls: "text-ok" },
  missing: { icon: "✗", sr: "karşılamıyor", cls: "text-bad" },
  unknown: { icon: "?", sr: "bilinmiyor", cls: "text-fg-muted" },
};

/** Tek istek satırı: işaret + etiket + neden. `quote`: ilandan alıntı <details> ile açılır (dokunmatikte de çalışır). */
export function ReqItem({ line, quote = false }: { line: ReqLine; quote?: boolean }) {
  const m = MARK[line.status];
  const head = (
    <>
      <span aria-hidden="true" className={`${m.cls} inline-block w-4 font-semibold`}>{m.icon}</span>
      <span className="sr-only">{m.sr}: </span>
      <span className="font-medium">{line.text}</span>
      <span className="text-fg-muted"> — {line.reason}</span>
    </>
  );
  return (
    <li data-testid="req-line" data-status={line.status}>
      {quote && line.quote ? (
        <details>
          <summary className="cursor-pointer">{head}</summary>
          <blockquote className="ml-4 mt-1 border-l-2 border-line pl-2 text-xs text-fg-muted">İlanda: “{line.quote}”</blockquote>
        </details>
      ) : (
        <p>{head}</p>
      )}
    </li>
  );
}
