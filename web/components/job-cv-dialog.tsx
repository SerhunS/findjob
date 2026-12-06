"use client";
import { Download, X } from "lucide-react";
import { Dialog, Popover } from "radix-ui";
import * as React from "react";
import { buildJobCvAction, saveJobCvAction } from "@/app/(app)/ilanlar/actions";
import { CvPreview } from "@/components/profile/cv-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { signed } from "@/lib/cv-tailor";
import type { JobCvResult } from "@/lib/job-cv";

export type MissingSkill = { name: string; required: boolean };
export type EvidenceOption = { id: string; label: string };
type Answer = { have: boolean; evidence: string };

const HINT = "İstersen bu beceriyi nerede kullandığını seç (proje ya da iş). Seçersen CV'de o maddenin altında görünür; seçmezsen yalnızca Beceriler bölümüne eklenir.";

/** "İlana uygun CV hazırla": eksik beceriler için Var/Yok soruları -> kurma -> ortalanmış pencerede vurgulu önizleme ve puan farkı. Radix Dialog: odak tuzağı, Esc, arka plana tıklayınca kapanma. */
export function JobCvDialog({ jobId, missing, evidence, ai }: { jobId: string; missing: MissingSkill[]; evidence: EvidenceOption[]; ai: { available: boolean; consent: boolean } }) {
  const [open, setOpen] = React.useState(false);
  const [answers, setAnswers] = React.useState<Record<string, Answer>>({});
  const [pop, setPop] = React.useState<string | null>(null);
  const [useAi, setUseAi] = React.useState(ai.consent);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [result, setResult] = React.useState<JobCvResult | null>(null);
  const [oldSummary, setOldSummary] = React.useState(false);
  const [saved, setSaved] = React.useState(false);

  const build = async () => {
    setBusy(true);
    setError("");
    const list = missing.flatMap((m) => (answers[m.name]?.have ? [{ skill: m.name, evidence: answers[m.name].evidence || null }] : []));
    const r = await buildJobCvAction(jobId, list, useAi && ai.available).catch(() => ({ error: "CV hazırlanamadı. Biraz sonra tekrar dene." }));
    setBusy(false);
    if ("error" in r) setError(r.error);
    else {
      setResult(r.result);
      setSaved(false);
      setOldSummary(false);
    }
  };
  const save = async () => {
    const r = await saveJobCvAction(jobId).catch(() => ({ error: "Kaydedilemedi. Biraz sonra tekrar dene." }));
    if ("error" in r) setError(r.error);
    else setSaved(true);
  };
  const onOpen = (o: boolean) => {
    setOpen(o);
    if (o) {
      setResult(null);
      setError("");
      if (!missing.length && !ai.available) void build(); // sorulacak bir şey yok
    }
  };
  const set = (name: string, a: Partial<Answer> | null) => setAnswers((s) => ({ ...s, [name]: a ? { have: true, evidence: a.evidence ?? s[name]?.evidence ?? "" } : { have: false, evidence: "" } }));
  const label = (id: string) => evidence.find((e) => e.id === id)?.label;

  const cv = result && oldSummary && result.oldSummary ? { ...result.cv, summary: result.oldSummary } : result?.cv;
  const delta = result ? result.after - result.before : 0;
  return (
    <Dialog.Root open={open} onOpenChange={onOpen}>
      <Dialog.Trigger asChild>
        <Button type="button" variant="outline" className="w-full">İlana uygun CV hazırla</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay data-testid="cv-backdrop" className="fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-sm" />
        <Dialog.Content aria-modal="true" data-testid="cv-pencere" className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-md border border-line-strong bg-bg p-5 text-fg sm:p-8 md:w-[60vw] md:max-w-5xl">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-xl font-semibold">İlana uygun CV</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-fg-muted">Genel CV’nin kopyası ilana göre uyarlanır; genel CV’n değişmez. Gerçeklerinde olmayan hiçbir şey eklenmez.</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Pencereyi kapat"><X aria-hidden="true" /></Button>
            </Dialog.Close>
          </div>

          {!result && !busy && (missing.length > 0 || ai.available) && (
            <div className="grid gap-5" data-testid="cv-sorular">
              {missing.length > 0 ? (
                <section aria-labelledby="cv-bunlar" className="grid gap-3">
                  <h3 id="cv-bunlar" className="text-base font-semibold">Bunlar sende var mı?</h3>
                  <p className="text-sm text-fg-muted">İlanın istediği ama gerçeklerinde bulamadığım beceriler. Yalnızca “Var” dediklerin eklenir; cevaplamadıkların eklenmez.</p>
                  <ul className="grid gap-2">
                    {missing.map((m) => {
                      const a = answers[m.name];
                      return (
                        <li key={m.name} data-testid="cv-soru" className="flex flex-wrap items-center justify-between gap-2 border border-line bg-surface p-3">
                          <span className="flex items-center gap-2 font-medium">{m.name} <Badge variant={m.required ? "bad" : "muted"}>{m.required ? "Gerekli" : "Tercih edilen"}</Badge></span>
                          <div role="group" aria-label={`${m.name} sende var mı?`} className="flex items-center gap-2">
                            <Popover.Root open={pop === m.name} onOpenChange={(o) => !o && setPop(null)}>
                              <Popover.Anchor asChild>
                                <Button type="button" size="sm" variant={a?.have ? "default" : "outline"} aria-pressed={!!a?.have} onClick={() => { set(m.name, {}); setPop(m.name); }}>Var</Button>
                              </Popover.Anchor>
                              <Popover.Portal>
                                <Popover.Content align="end" sideOffset={6} data-testid="cv-kanit" className="z-[60] grid w-72 gap-3 rounded-md border border-line-strong bg-surface p-4 text-sm shadow-lg">
                                  <p>{HINT}</p>
                                  <select aria-label={`${m.name} için kullandığın yer`} value={a?.evidence ?? ""} onChange={(e) => set(m.name, { evidence: e.target.value })} className="h-9 border border-control bg-surface-2 px-2 text-fg">
                                    <option value="">Seçmiyorum (yalnızca Beceriler)</option>
                                    {evidence.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
                                  </select>
                                  <Button type="button" size="sm" onClick={() => setPop(null)}>Tamam</Button>
                                </Popover.Content>
                              </Popover.Portal>
                            </Popover.Root>
                            <Button type="button" size="sm" variant={a && !a.have ? "default" : "outline"} aria-pressed={!!a && !a.have} onClick={() => { set(m.name, null); setPop(null); }}>Yok</Button>
                          </div>
                          {a?.have && <p className="w-full text-xs text-fg-muted">{a.evidence ? `“${label(a.evidence)}” altında görünecek.` : "Yalnızca Beceriler bölümüne eklenecek."}</p>}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : (
                <p className="text-sm text-fg-muted">İlanın istediği becerilerin hepsi gerçeklerinde var.</p>
              )}
              {ai.available && (
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} className="mt-1 size-4 accent-[var(--accent)]" />
                  <span>Özetimi ilana göre yapay zekâ ile yeniden yaz. Özetin, deneyim/proje/beceri kayıtların (iletişim bilgilerin hariç) ve ilan başlığı yapay zekâ servisine gönderilir; yalnız gerçeklerindeki bilgiyle yazılır, doğrulanamazsa eski özetin kalır. Günlük hakkından 1 düşer.</span>
                </label>
              )}
              <div><Button type="button" onClick={build}>CV’yi hazırla</Button></div>
            </div>
          )}

          {busy && <p role="status" className="text-sm text-fg-muted">CV hazırlanıyor…</p>}
          {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}

          {result && cv && (
            <div className="grid gap-5" data-testid="cv-sonuc">
              <section aria-label="Puan farkı" className="grid gap-2 border border-line bg-surface p-4">
                <p className="text-lg font-semibold tabular-nums" data-testid="cv-skor">
                  Genel CV: %{result.before} → Bu ilana özel CV: %{result.after} <span className={delta > 0 ? "text-ok" : delta < 0 ? "text-bad" : "text-fg-muted"}>({signed(delta)})</span>
                </p>
                {result.breakdown.length > 0 && (
                  <ul className="grid gap-0.5 text-sm tabular-nums" data-testid="cv-dokum">
                    {result.breakdown.map((l) => <li key={l.text}>{signed(l.points)}: {l.text}</li>)}
                  </ul>
                )}
                {result.breakdown.some((l) => l.points === 0) && <p className="text-xs text-fg-muted">Sıralama puanı değiştirmez; ilgili kayıtlar okuyucunun önce göreceği yere gelir.</p>}
              </section>
              <section aria-label="Değişiklikler" className="grid gap-1.5 text-sm">
                <h3 className="caption-mono text-fg-muted">Neler değişti</h3>
                <ul className="list-disc pl-5" data-testid="cv-degisiklik">
                  {result.changes.map((c) => <li key={c}>{c}</li>)}
                </ul>
                {result.note && <p className="text-fg-muted" data-testid="cv-not">{result.note}</p>}
                {result.oldSummary && (
                  <label className="mt-1 flex items-center gap-2">
                    <input type="checkbox" checked={oldSummary} onChange={(e) => setOldSummary(e.target.checked)} className="size-4 accent-[var(--accent)]" />
                    Eski özeti göster
                  </label>
                )}
                <p className="text-xs text-fg-muted">Önizlemede yeşil: eklenen ya da yeniden yazılan metin; ↑: ilana göre öne alınan kayıt.</p>
              </section>
              <CvPreview cv={cv} title="İlana özel CV önizlemesi" marks={oldSummary ? { ...result.marks, summary: undefined } : result.marks} />
              <div className="flex flex-wrap items-center gap-2">
                <Button asChild variant="outline" size="sm"><a href={`/api/cv?f=pdf&job=${encodeURIComponent(jobId)}`} download><Download aria-hidden="true" />PDF indir</a></Button>
                <Button asChild variant="outline" size="sm"><a href={`/api/cv?f=docx&job=${encodeURIComponent(jobId)}`} download><Download aria-hidden="true" />Word indir</a></Button>
                <Button type="button" size="sm" onClick={save} disabled={saved}>{saved ? "Kaydedildi" : "Belgelerime kaydet"}</Button>
                <Dialog.Close asChild><Button type="button" size="sm" variant="ghost">Kapat</Button></Dialog.Close>
              </div>
              {saved && <p role="status" className="text-sm text-ok">Belgelerine kaydedildi. “Başvuru belgeleri oluştur” artık bu CV’yi kullanır.</p>}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
