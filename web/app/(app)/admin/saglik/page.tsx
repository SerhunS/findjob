import type { Metadata } from "next";
import Link from "next/link";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { Card, ColHead, DataTable, Dl, MetricTable, StatusChip, fmtBytes, fmtDate } from "@/components/admin/health-ui";
import { PageHeader } from "@/components/page-header";
import { computeHealth, sampleKinds, fmtPct, kindOf, pct, SAMPLE_SIZE, SCORE_BANDS, SECTION_WEIGHT, statusOf, STATUS_LABEL, THRESHOLDS, POINTS, MIN_LABELS_FOR_ACCURACY } from "@/lib/health";
import { loadHealth } from "@/lib/health-data";

export const metadata: Metadata = { title: "Sağlık" };
export const dynamic = "force-dynamic";

const KIND_LABEL = (k: string) => (kindOf(k) === "location" ? "Konum" : `Seviye · kaynak: ${k.split(":")[1]}`);

export default async function SaglikPage() {
  const d = await loadHealth();
  const h = computeHealth(d);
  const [ilan, dogruluk, kullanici, altyapi] = h.sections;
  const ev = d.accuracy.eval;
  const u = d.users;
  const noRows = <tr><td colSpan={9} className="px-3 py-3 text-fg-muted">Veri yok.</td></tr>;

  return (
    <>
      <PageHeader section="ADMİN" lead="Site" title="sağlığı" meta={`${d.jobs.open} açık ilan · ${u.count} kullanıcı`} />
      <div className="mx-auto grid max-w-5xl min-w-0 grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <AdminTabs />

        <Card id="genel" title="Genel skor" explain="Dört bölümün tek sayıda özeti (0–100): sitenin şu an ne kadar sağlıklı olduğunu bir bakışta gösterir." chip={<StatusChip status={h.status} />}>
          <p className="text-4xl font-semibold tabular" data-testid="genel-skor">{h.score ?? "—"}<span className="text-lg text-fg-muted"> / 100</span></p>
          <DataTable caption="Bölüm skorları" min="24rem" head={<><ColHead label="Bölüm" /><ColHead label="Skor" /><ColHead label="Ağırlık" tip="Genel skora katkı payı" /><ColHead label="Durum" /></>}>
            {h.sections.map((s) => (
              <tr key={s.id} className="border-b border-line last:border-0">
                <th scope="row" className="px-3 py-2 font-normal">{s.title}</th>
                <td className="tabular px-3 py-2">{s.score ?? "—"}</td>
                <td className="tabular px-3 py-2">%{SECTION_WEIGHT[s.id]}</td>
                <td className="px-3 py-2"><StatusChip status={s.status} /></td>
              </tr>
            ))}
          </DataTable>
          <p className="text-xs text-fg-muted">
            Formül: her ölçüt İyi = {POINTS.ok}, Dikkat = {POINTS.warn}, Sorun = {POINTS.bad} puan alır; bölüm skoru ölçütlerin ortalamasıdır; genel skor bölümlerin ağırlıklı ortalamasıdır (verisi olmayan bölüm hesaba katılmaz). {SCORE_BANDS.ok}+ İyi, {SCORE_BANDS.warn}+ Dikkat, altı Sorun. Eşikler <code>lib/health.ts</code> içindeki <code>THRESHOLDS</code> nesnesindedir. Veriler en çok 60 sn eskidir.
          </p>
        </Card>

        <Card id="yapilacaklar" title="Yapılacaklar" explain="Dikkat ya da Sorun durumundaki ölçütlerden otomatik üretilir; önce Sorun olanlar gelir.">
          {h.todos.length === 0 ? (
            <p className="text-sm" data-testid="yapilacak-yok">Yapılacak bir şey yok, her şey iyi görünüyor.</p>
          ) : (
            <ul className="grid gap-2 text-sm" data-testid="yapilacaklar">
              {h.todos.map((t, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-2 border-b border-line pb-2 last:border-0">
                  <StatusChip status={t.status} />
                  <span className="text-fg-muted">{t.section}:</span>
                  <span>{t.text}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card id="ilan" title="İlan verisi" explain={ilan.explain} chip={<StatusChip status={ilan.status} />}>
          <MetricTable caption="İlan verisi ölçütleri" metrics={ilan.metrics} />
          <Dl items={[["Açık ilan (ham)", d.jobs.open], ["Açık ilan (tekil)", d.jobs.unique], ["Kopya oranı", d.jobs.open ? `%${Math.round((1 - d.jobs.unique / d.jobs.open) * 100)}` : "—"], ["Yinelenen ilan kümesi", d.jobs.duplicateClusters], ["Firma", d.jobs.companiesTotal], ["Okunur adı olmayan firma", d.jobs.companiesNoDisplayName],
            ...(d.jobs.analysis ? [["İlan analizi", `${fmtPct(pct(d.jobs.analysis.ai, d.jobs.open))} YZ · ${fmtPct(pct(d.jobs.analysis.rules, d.jobs.open))} kural · ${d.jobs.analysis.missing} eksik`] as [string, string]] : [])]} />
          <h3 className="text-sm font-semibold">Kaynağa göre açık ilanlar</h3>
          <DataTable caption="Kaynağa göre ilan veri kalitesi" min="44rem" head={<>
            <ColHead label="Kaynak" /><ColHead label="Açık" tip="Kapanmamış ilan sayısı" />
            <ColHead label="Seviye belirsiz" tip="Seviyesi (stajyer…senior) tespit edilemeyen ilanların oranı" />
            <ColHead label="Açıklamasız" tip="Açıklama metni boş ilanların oranı" />
            <ColHead label="Konumsuz" tip="Hiç il/ülke kodu çıkarılamayan ilanların oranı" />
            <ColHead label="Görülmeyen" tip="3 günden uzun süredir taramada görünmeyen ilanların oranı" />
          </>}>
            {d.jobs.bySource.length === 0 ? noRows : d.jobs.bySource.map((s) => (
              <tr key={s.source} className="border-b border-line last:border-0">
                <th scope="row" className="px-3 py-2 font-normal">{s.source}</th>
                <td className="tabular px-3 py-2">{s.total}</td>
                <td className="tabular px-3 py-2">{fmtPct(pct(s.unknownSeniority, s.total))} <StatusChip status={statusOf("unknownSeniorityPct", pct(s.unknownSeniority, s.total))} /></td>
                <td className="tabular px-3 py-2">{fmtPct(pct(s.noDescription, s.total))}</td>
                <td className="tabular px-3 py-2">{fmtPct(pct(s.noLocation, s.total))}</td>
                <td className="tabular px-3 py-2">{fmtPct(pct(s.stale, s.total))}</td>
              </tr>
            ))}
          </DataTable>
          <h3 className="text-sm font-semibold">Seviye kaynağına göre belirsiz oranı</h3>
          <p className="text-xs text-fg-muted">Seviye şu yollarla bulunur: field (kariyer.net alanı), years (deneyim yılı), title (başlık), desc (açıklama), model, ai (yapay zekâ), user (elle). &quot;yok&quot; = kaynağı kayıtlı değil.</p>
          <DataTable caption="Seviye kaynağına göre belirsiz seviye" min="24rem" head={<><ColHead label="Seviye kaynağı" /><ColHead label="Açık" /><ColHead label="Belirsiz" /><ColHead label="Oran" /></>}>
            {d.jobs.bySenioritySource.length === 0 ? noRows : d.jobs.bySenioritySource.map((s) => (
              <tr key={s.source} className="border-b border-line last:border-0">
                <th scope="row" className="px-3 py-2 font-normal">{s.source}</th>
                <td className="tabular px-3 py-2">{s.total}</td>
                <td className="tabular px-3 py-2">{s.unknown}</td>
                <td className="tabular px-3 py-2">{fmtPct(pct(s.unknown, s.total))}</td>
              </tr>
            ))}
          </DataTable>
          <h3 className="text-sm font-semibold">Kaynak başına son başarı ve son hata</h3>
          <DataTable caption="Kaynak başına son başarılı tarama ve son hata" min="40rem" head={<><ColHead label="Kaynak" /><ColHead label="Son başarılı tarama" /><ColHead label="Son hata" /><ColHead label="Hata zamanı" /></>}>
            {d.jobs.runs.length === 0 ? noRows : d.jobs.runs.map((r) => (
              <tr key={r.source} className="border-b border-line last:border-0">
                <th scope="row" className="px-3 py-2 font-normal">{r.source}</th>
                <td className="px-3 py-2">{fmtDate(r.lastSuccessAt)}</td>
                <td className="px-3 py-2 text-bad">{r.lastError ?? ""}</td>
                <td className="px-3 py-2">{r.lastErrorAt ? fmtDate(r.lastErrorAt) : ""}</td>
              </tr>
            ))}
          </DataTable>
        </Card>

        <Card id="dogruluk" title="Doğruluk" explain={dogruluk.explain} chip={<StatusChip status={dogruluk.status} />}>
          <MetricTable caption="Doğruluk ölçütleri" metrics={dogruluk.metrics} />
          <p className="text-sm text-fg-muted" data-testid="eval-tarih">
            {ev && ev.ads > 0 ? `Beceri değerlendirmesi ${ev.ads} gerçek ilan üzerinde, ${fmtDate(new Date(ev.generatedAt))} tarihinde yapıldı (precision: bulunan becerilerin doğru oranı; recall: olması gerekenlerin bulunma oranı).` : "Beceri değerlendirmesi henüz çalışmadı."}
          </p>
          <h3 className="text-sm font-semibold">Elle etiketlenen örneklemler</h3>
          <p className="text-xs text-fg-muted">Her tür için en çok {SAMPLE_SIZE} ilan etiketlenir; {MIN_LABELS_FOR_ACCURACY}&apos;ten az etiketle durum rozeti ve genel skora katkı yoktur. Doğruluk eşikleri: İyi ≥ {fmtPct(THRESHOLDS.labeledAccuracy.warn * 100)}, Sorun &lt; {fmtPct(THRESHOLDS.labeledAccuracy.bad * 100)}.</p>
          <DataTable caption="Doğruluk örneklemi sonuçları" min="32rem" head={<><ColHead label="Tür" /><ColHead label="Etiketli" tip={`Hedef: ${SAMPLE_SIZE}`} /><ColHead label="Doğru" /><ColHead label="Doğruluk" /><ColHead label="Etiketle" /></>}>
            {sampleKinds(d.jobs.bySenioritySource.map((s) => s.source), d.accuracy.rows).map((k) => {
              const r = d.accuracy.rows.find((x) => x.kind === k) ?? { kind: k, labeled: 0, correct: 0 };
              const acc = r.labeled > 0 ? r.correct / r.labeled : null;
              return (
                <tr key={k} className="border-b border-line last:border-0" data-kind={k}>
                  <th scope="row" className="px-3 py-2 font-normal">{KIND_LABEL(k)}</th>
                  <td className="tabular px-3 py-2">{r.labeled}/{SAMPLE_SIZE}</td>
                  <td className="tabular px-3 py-2">{r.correct}</td>
                  <td className="tabular px-3 py-2">{acc == null ? "—" : fmtPct(acc * 100)} {r.labeled >= MIN_LABELS_FOR_ACCURACY ? <StatusChip status={statusOf("labeledAccuracy", acc)} /> : acc != null && <span className="text-xs text-fg-muted">(az örnek)</span>}</td>
                  <td className="px-3 py-2"><Link className="underline underline-offset-4" href={`/admin/saglik/ornekleme?kind=${encodeURIComponent(k)}`}>Etiketle<span className="sr-only">: {KIND_LABEL(k)}</span></Link></td>
                </tr>
              );
            })}
          </DataTable>
        </Card>

        <Card id="kullanici" title="Kullanıcı tarafı" explain={kullanici.explain} chip={<StatusChip status={kullanici.status} />}>
          <MetricTable caption="Kullanıcı ölçütleri" metrics={kullanici.metrics} />
          <Dl items={[
            ["Kullanıcı / sınır", `${u.count} / ${u.limit}`],
            ["Gerçeği (fact) olmayan profil", u.noFacts],
            ["Becerisi olmayan profil", u.noSkills],
            ["CV'si olmayan profil", u.noCv],
            ["Son 7 günde üretilen belge", u.docs7d],
            ["Bugünkü yapay zekâ kullanımı (toplam)", u.aiToday],
            ["Öğrenci doğrulaması (doğrulanan / toplam)", `${u.studentsVerified} / ${u.studentsTotal}`],
          ]} />
        </Card>

        <Card id="altyapi" title="Altyapı" explain={altyapi.explain} chip={<StatusChip status={altyapi.status} />}>
          <MetricTable caption="Altyapı ölçütleri" metrics={altyapi.metrics} />
          <Dl items={[
            ["Son deploy", d.infra.commit ? <code key="c">{d.infra.commit.slice(0, 7)}</code> : "bilinmiyor (VERCEL_GIT_COMMIT_SHA yok)"],
            ["Veritabanı boyutu", fmtBytes(d.infra.dbBytes)],
            ["İlan satırı (toplam / kapalı)", `${d.infra.rows.job} / ${d.infra.rows.jobClosed}`],
            ["Firma satırı", d.infra.rows.company],
            ["Kullanıcı satırı", d.infra.rows.user],
            ["Belge satırı", d.infra.rows.document],
            ["Tarama kaydı", d.infra.rows.collectRun],
            ["Son cron koşusu", d.infra.cron ? `${fmtDate(d.infra.cron.at)} · ${Math.round(d.infra.cron.seconds)} sn (sınır 300, uyarı 240)` : "kayıt yok"],
          ]} />
          <h3 className="text-sm font-semibold">LinkedIn / JSearch / Apify hataları (son tarama)</h3>
          {d.infra.apiErrors.length === 0 ? <p className="text-sm text-fg-muted">Hata yok.</p> : (
            <ul className="grid gap-1 text-sm">{d.infra.apiErrors.map((e) => <li key={e.source}><span className="font-semibold">{e.source}:</span> <span className="text-bad">{e.error}</span></li>)}</ul>
          )}
        </Card>
        <p className="text-xs text-fg-muted">Durum etiketleri: {Object.values(STATUS_LABEL).join(" · ")}.</p>
      </div>
    </>
  );
}
