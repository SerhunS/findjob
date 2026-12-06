import * as React from "react";
import { STATUS_LABEL, type Metric, type Status } from "@/lib/health";
import { cn } from "@/lib/utils";

const TONE: Record<Status, string> = { ok: "border-ok text-ok", warn: "border-warn text-warn", bad: "border-bad text-bad" };

/** Durum rozeti: renge ek olarak metin ("İyi/Dikkat/Sorun") taşır. */
export function StatusChip({ status }: { status: Status | null }) {
  if (!status) return <span className="inline-block border border-line px-1.5 py-0.5 text-xs text-fg-muted">Veri yok</span>;
  return <span data-status={status} className={cn("inline-block border px-1.5 py-0.5 text-xs font-semibold", TONE[status])}>{STATUS_LABEL[status]}</span>;
}

/** Sütun başlığı: fare/odak ile açıklama (title) + ekran okuyucu için gizli metin. Dokunmatikte açıklama sütun sözlüğünde de yazılı. */
export function ColHead({ label, tip }: { label: string; tip?: string }) {
  return (
    <th scope="col" className="px-3 py-2 font-medium">
      {tip ? (
        <span title={tip} tabIndex={0} className="cursor-help underline decoration-dotted underline-offset-4">
          {label}
          <span className="sr-only">: {tip}</span>
        </span>
      ) : label}
    </th>
  );
}

export function DataTable({ caption, head, children, min = "32rem" }: { caption: string; head: React.ReactNode; children: React.ReactNode; min?: string }) {
  return (
    <div className="overflow-x-auto border border-line">
      <table className="w-full text-left text-sm" style={{ minWidth: min }}>
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line-strong bg-surface-2 text-fg-muted"><tr>{head}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function MetricTable({ caption, metrics }: { caption: string; metrics: Metric[] }) {
  return (
    <DataTable caption={caption} min="24rem" head={<><ColHead label="Ölçüt" /><ColHead label="Değer" /><ColHead label="Durum" /></>}>
      {metrics.map((x) => (
        <tr key={x.key} className="border-b border-line last:border-0" data-metric={x.key}>
          <th scope="row" className="px-3 py-2 font-normal">{x.label}</th>
          <td className="tabular px-3 py-2">{x.text}</td>
          <td className="px-3 py-2"><StatusChip status={x.status} /></td>
        </tr>
      ))}
    </DataTable>
  );
}

export function Card({ id, title, explain, chip, children }: { id: string; title: string; explain: string; chip?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} data-testid={`bolum-${id}`} className="grid gap-3 border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id={id} className="text-lg font-semibold">{title}</h2>
        {chip}
      </div>
      <p className="text-sm text-fg-muted">{explain}</p>
      {children}
    </section>
  );
}

export function Dl({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 border-b border-line py-1">
          <dt className="text-fg-muted">{k}</dt>
          <dd className="tabular text-right">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const fmtDate = (d: Date | null) => (d ? new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(d) : "—");
export const fmtBytes = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : `${(b / 1e6).toFixed(1)} MB`);
