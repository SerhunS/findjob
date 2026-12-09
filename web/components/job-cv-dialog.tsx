"use client";
import { Download, History, Sparkles, X } from "lucide-react";
import { Dialog } from "radix-ui";
import * as React from "react";
import { buildJobCvAction, saveJobCvAction, setJobCvOrderAction } from "@/app/(app)/ilanlar/actions";
import { CvPreview } from "@/components/profile/cv-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { signed } from "@/lib/cv-tailor";
import type { SectionKey } from "@/lib/cv-order";
import type { JobCvResult } from "@/lib/job-cv";

export type MissingSkill = { name: string; required: boolean };
export type EvidenceOption = { id: string; label: string };
type Answer = { have: boolean; evidence: string };


/** "İlana uygun CV hazırla": eksik beceriler için Var/Yok soruları (Var deyince "Nerede kullandın?" aynı kartta açılır) -> kurma -> ortalanmış pencerede puan farkı ve eski/yeni CV önizlemesi. Radix Dialog: odak tuzağı, Esc, arka plana tıklayınca kapanma. */
export function JobCvDialog({ jobId, missing, evidence, ai }: { jobId: string; missing: MissingSkill[]; evidence: EvidenceOption[]; ai: { available: boolean; consent: boolean } }) {
  const [open, setOpen] = React.useState(false);
  const [answers, setAnswers] = React.useState<Record<string, Answer>>({});
  const [useAi, setUseAi] = React.useState(ai.consent);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [result, setResult] = React.useState<JobCvResult | null>(null);
  const [showOld, setShowOld] = React.useState(false);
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
      setShowOld(false);
    }
  };
  const save = async () => {
    const r = await saveJobCvAction(jobId).catch(() => ({ error: "Kaydedilemedi. Biraz sonra tekrar dene." }));
    if ("error" in r) setError(r.error);
    else setSaved(true);
  };
  // Bölüm sırası yalnız bu ilanın CV'sine yazılır; hemen yansıtılır, kayıt başarısızsa eski sıraya dönülür. Puan değişmez.
  const reorder = async (order: string[] | null) => {
    if (!result) return;
    const prev = result;
    if (order) setResult({ ...result, cv: { ...result.cv, order: order as SectionKey[], customOrder: true } });
    setError("");
    const r = await setJobCvOrderAction(jobId, order).catch(() => ({ error: "Sıra kaydedilemedi. Biraz sonra tekrar dene." }));
    if ("error" in r) {
      setResult(prev);
      setError(r.error);
    } else {
      setResult((cur) => (cur ? { ...cur, cv: r.cv } : cur));
      setSaved(false);
    }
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
                    {missing.map((m, i) => {
                      const a = answers[m.name];
                      return (
                        <li key={m.name} data-testid="cv-soru" className="grid gap-3 border border-line bg-surface p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-medium">{m.name} <Badge variant={m.required ? "bad" : "muted"}>{m.required ? "Gerekli" : "Tercih edilen"}</Badge></span>
                            <div role="group" aria-label={`${m.name} sende var mı?`} className="flex items-center gap-2">
                              <Button type="button" size="sm" variant={a?.have ? "default" : "outline"} aria-pressed={!!a?.have} onClick={() => set(m.name, {})}>Var</Button>
                              <Button type="button" size="sm" variant={a && !a.have ? "default" : "outline"} aria-pressed={!!a && !a.have} onClick={() => set(m.name, null)}>Yok</Button>
                            </div>
                          </div>
                          {a?.have && (
                            <div data-testid="cv-kanit" className="grid gap-1.5 text-sm">
                              <label htmlFor={`cv-yer-${i}`} className="text-fg-muted">Nerede kullandın? (isteğe bağlı)</label>
                              <select id={`cv-yer-${i}`} aria-describedby={`cv-yer-not-${i}`} value={a.evidence} onChange={(e) => set(m.name, { evidence: e.target.value })} className="h-9 w-full min-w-0 border border-control bg-surface-2 px-2 text-fg">
                                <option value="">Seçmiyorum (yalnızca Beceriler)</option>
                                {evidence.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
                              </select>
                              <p id={`cv-yer-not-${i}`} className="text-xs text-fg-muted">{a.evidence ? `“${label(a.evidence)}” altında görünecek.` : "Yalnızca Beceriler bölümüne eklenecek."}</p>
                            </div>
                          )}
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
                  <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} className="mt-1 size-4 accent-[var(--check)]" />
                  <span>CV’mi ilana göre yapay zekâ ile uyarla: maddelerimi, özetimi ve başlık satırımı ilanın diliyle yeniden yaz. Özetin, deneyim/proje/beceri kayıtların (iletişim bilgilerin hariç) ve ilan başlığı yapay zekâ servisine gönderilir; yalnız gerçeklerindeki bilgiyle yazılır, doğrulanamayan metin olduğu gibi kalır. Günlük hakkından 1 düşer.</span>
                </label>
              )}
              <div><Button type="button" onClick={build}>CV’yi hazırla</Button></div>
            </div>
          )}

          {busy && <p role="status" className="text-sm text-fg-muted">CV hazırlanıyor…</p>}
          {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}

          {result && (
            <div className="grid gap-4" data-testid="cv-sonuc">
              <section aria-label="Puan farkı" className="grid gap-1 border border-line bg-surface p-4">
                <p className="text-lg font-semibold tabular-nums" data-testid="cv-skor">
                  Genel CV: %{result.before} → Bu ilana özel CV: %{result.after} <span className={delta > 0 ? "text-ok" : delta < 0 ? "text-bad" : "text-fg-muted"}>({signed(delta)})</span>
                </p>
                {result.breakdown.length > 0 && (
                  <details data-testid="cv-detay" className="text-sm">
                    <summary className="w-fit cursor-pointer text-fg-muted underline underline-offset-4">Puan nereden geldi?</summary>
                    <ul className="mt-2 grid gap-0.5 tabular-nums" data-testid="cv-dokum">
                      {result.breakdown.map((l) => <li key={l.text}>{signed(l.points)}: {l.text}</li>)}
                    </ul>
                    {result.breakdown.some((l) => l.points === 0) && <p className="mt-1 text-xs text-fg-muted">Sıralama puanı değiştirmez; ilgili kayıtlar okuyucunun önce göreceği yere gelir.</p>}
                  </details>
                )}
                {result.note && <p className="text-sm text-fg-muted" data-testid="cv-not">{result.note}</p>}
              </section>
              <CvPreview
                cv={showOld ? result.general : result.cv}
                title={showOld ? "Genel CV (eski)" : "Bu ilana özel CV"}
                marks={showOld ? undefined : result.marks}
                onReorder={showOld ? undefined : reorder}
                onReset={showOld ? undefined : () => void reorder(null)}
                corner={
                  <button type="button" data-testid="cv-eski-yeni" aria-pressed={showOld} onClick={() => setShowOld(!showOld)} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md px-2 text-sm text-fg-muted hover:bg-surface-2 hover:text-fg aria-pressed:text-fg">
                    {showOld ? <Sparkles className="size-[18px]" aria-hidden="true" /> : <History className="size-[18px]" aria-hidden="true" />}
                    {showOld ? "Yeni CV’yi göster" : "Eski CV’yi göster"}
                  </button>
                }
              />
              {!showOld && <p className="text-xs text-fg-muted">Yeşil: eklenen ya da yeniden yazılan metin; ↑: ilana göre öne alınan kayıt.</p>}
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
