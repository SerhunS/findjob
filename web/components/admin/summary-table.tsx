import type { Summary } from "@/collect/run";

export function SummaryTable({ summary }: { summary: Summary }) {
  return (
    <div className="grid gap-2">
      <p className="text-sm text-fg-muted">
        {Math.round(summary.durationMs / 1000)} sn sürdü, {summary.companies} firma{summary.partial && " · süre/hata nedeniyle kısmi tarama (kapatma yalnızca tamamlanan kaynaklarda yapıldı)"}
      </p>
      <div className="overflow-x-auto border border-line">
        <table className="w-full min-w-[42rem] text-left text-sm">
          <thead className="border-b border-line-strong bg-surface-2 text-fg-muted">
            <tr>
              {["Kaynak", "Çekilen", "Yeni", "Güncel", "Kapanan", "İstek", "Hata"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {summary.sources.map((s) => (
              <tr key={s.name} className="border-b border-line last:border-0">
                <th scope="row" className="px-3 py-2 font-normal">{s.name}</th>
                <td className="tabular px-3 py-2">{s.fetched}</td>
                <td className="tabular px-3 py-2">{s.inserted}</td>
                <td className="tabular px-3 py-2">{s.updated}</td>
                <td className="tabular px-3 py-2">{s.closed}</td>
                <td className="tabular px-3 py-2">{s.requests ?? ""}</td>
                <td className="px-3 py-2 text-bad">{s.error ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
