import type { Summary } from "@/collect/run";
import { ColHead } from "@/components/admin/health-ui";

export const SUMMARY_COLS: [string, string][] = [
  ["Çekilen", "Kaynaktan bu taramada indirilen ilan sayısı."],
  ["Yeni", "Veritabanında daha önce olmayan, ilk kez eklenen ilan."],
  ["Güncel", "Zaten kayıtlı olup bu taramada yeniden görülen ve güncellenen ilan."],
  ["Kapanan", "Kaynakta artık yer almadığı için kapalı işaretlenen ilan."],
  ["İstek", "Kaynağa atılan HTTP isteği sayısı (JSearch/Apify gibi kotalı kaynaklarda önemli)."],
  ["Hata", "Kaynak çekilirken oluşan hata; boşsa sorunsuz."],
];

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
              <ColHead label="Kaynak" tip="Verinin geldiği site ya da API." />
              {SUMMARY_COLS.map(([h, tip]) => <ColHead key={h} label={h} tip={tip} />)}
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
      <dl className="grid gap-1 text-xs text-fg-muted sm:grid-cols-2">
        {SUMMARY_COLS.map(([h, tip]) => <div key={h}><dt className="inline font-semibold text-fg">{h}: </dt><dd className="inline">{tip}</dd></div>)}
      </dl>
    </div>
  );
}
