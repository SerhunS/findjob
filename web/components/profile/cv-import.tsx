"use client";
import { FileUp } from "lucide-react";
import * as React from "react";
import { addDraftFacts, extractCv, type ExtractResult } from "@/app/(app)/profil/actions";
import { FormError } from "@/components/auth/form-error";
import { FactFields } from "@/components/profile/facts-editor";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FACT_KIND_LIST, factSummary, factToForm, parseFact, type FactKind } from "@/lib/facts";

type Item = { id: number; kind: FactKind; values: Record<string, string>; on: boolean };
type Ok = Exclude<ExtractResult, { error: string }>;

function Row({ item, set }: { item: Item; set: (patch: Partial<Item> | ((v: Record<string, string>) => Record<string, string>)) => void }) {
  const [edit, setEdit] = React.useState(false);
  const p = parseFact(item.kind, item.values);
  const s = "data" in p ? factSummary(item.kind, p.data) : { title: Object.values(item.values).find(Boolean) || "(boş)", sub: "" };
  const err = "error" in p ? p.error : null;
  return (
    <li className="border border-line bg-surface p-3">
      <div className="flex items-start gap-3">
        <Checkbox id={`cv-${item.id}`} checked={item.on} onCheckedChange={(v) => set({ on: v === true })} aria-label={`Seç: ${s.title}`} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="break-words font-medium">{s.title}</p>
          {s.sub && <p className="break-words text-sm text-fg-muted">{s.sub}</p>}
          {err && item.on && <p className="text-sm text-bad"><span className="font-semibold">Eksik: </span>{err}</p>}
        </div>
        <Button type="button" variant="outline" size="sm" aria-expanded={edit} aria-label={`${edit ? "Kapat" : "Düzenle"}: ${s.title}`} onClick={() => setEdit((e) => !e)}>{edit ? "Kapat" : "Düzenle"}</Button>
      </div>
      {edit && (
        <div className="mt-3 grid gap-3 border-t border-line pt-3">
          <FactFields kind={item.kind} init={item.values} idPrefix={`cv-${item.id}`} onChange={(k, v) => set((vals) => ({ ...vals, [k]: v }))} />
        </div>
      )}
    </li>
  );
}

/** "Özgeçmişten doldur": dosya/metin -> taslak önizleme -> seçilenleri ekle. Önizlemeden önce hiçbir şey kaydedilmez. */
export function CvImport({ aiAvailable, defaultOpen }: { aiAvailable: boolean; defaultOpen: boolean }) {
  const [res, setRes] = React.useState<Ok | null>(null);
  const [items, setItems] = React.useState<Item[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [ai, setAi] = React.useState(true); // shortcut: varsayılan açık; seçim her "Ayıkla"da profile.ai_consent'e yazılır
  const [open, setOpen] = React.useState(defaultOpen); // eklenince gerçekler listesi dolar; panel kendiliğinden kapanmasın
  const [pending, start] = React.useTransition();

  const extract = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (ai && aiAvailable) fd.set("ai", "1");
    setError(null);
    setDone(null);
    const f = fd.get("file");
    if (f instanceof File && f.size > 0) {
      if (f.size > 5 * 1024 * 1024) return setError("Dosya çok büyük (en çok 5 MB). Metni kopyalayıp yapıştırmayı dene.");
      if (!/\.(pdf|docx)$/i.test(f.name)) return setError("Yalnızca PDF veya Word (.docx) dosyası yükleyebilirsin.");
    }
    start(async () => {
      let r: Awaited<ReturnType<typeof extractCv>>;
      try {
        r = await extractCv(fd);
      } catch {
        return setError("Yüklenemedi (bağlantı ya da dosya sorunu). Tekrar dene ya da metni yapıştır.");
      }
      if ("error" in r) return setError(r.error);
      setRes(r);
      setItems(r.drafts.map((d, i) => ({ id: i, kind: d.kind, values: factToForm(d.kind, d.data), on: true })));
    });
  };

  const chosen = items.filter((i) => i.on);
  const invalid = chosen.some((i) => "error" in parseFact(i.kind, i.values));
  const add = () => {
    setError(null);
    start(async () => {
      const r = await addDraftFacts(JSON.stringify(chosen.map((i) => ({ kind: i.kind, values: i.values }))));
      if ("error" in r) return setError(r.error);
      setDone(`${r.added} gerçek eklendi${r.skipped ? `, ${r.skipped} tanesi zaten vardı` : ""}.`);
      setRes(null);
      setItems([]);
    });
  };
  const patch = (id: number) => (p: Partial<Item> | ((v: Record<string, string>) => Record<string, string>)) =>
    setItems((all) => all.map((i) => (i.id !== id ? i : typeof p === "function" ? { ...i, values: p(i.values) } : { ...i, ...p })));

  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="border border-line-strong bg-surface-2 p-4">
      <summary className="flex cursor-pointer items-center gap-2 font-semibold"><FileUp className="size-4" aria-hidden="true" />Özgeçmişten doldur</summary>
      <div className="mt-4 grid gap-4">
        {done && <p role="status" className="border-l-2 border-accent pl-3 text-sm">{done}</p>}
        {!res && (
          <form onSubmit={extract} className="grid gap-4" aria-label="Özgeçmişten doldur">
            <p className="text-sm text-fg-muted">PDF veya Word (.docx) yükle ya da metni yapıştır. Dosyan Profil, Belgeler sekmesinde saklanır, istediğin zaman silebilirsin. Hiçbir şey sen onaylamadan kaydedilmez.</p>
            <div className="grid gap-1.5">
              <Label htmlFor="cv-file">Özgeçmiş dosyası (PDF veya .docx, en çok 5 MB)</Label>
              <input id="cv-file" name="file" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="block w-full max-w-md text-sm file:mr-3 file:h-9 file:rounded-sm file:border file:border-control file:bg-transparent file:px-3 file:text-fg" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cv-text">ya da metni yapıştır</Label>
              <Textarea id="cv-text" name="text" rows={6} maxLength={30000} placeholder="Özgeçmişinin metnini buraya yapıştır…" />
            </div>
            {aiAvailable && (
              <div className="flex items-start gap-2">
                <Checkbox id="cv-ai" checked={ai} onCheckedChange={(v) => setAi(v === true)} className="mt-0.5" />
                <Label htmlFor="cv-ai" className="font-normal">Yapay zekâ ile ayıkla (ücretsiz modeller kullanılır; metin sağlayıcıya gönderilir)</Label>
              </div>
            )}
            <FormError message={error} />
            <div><Button type="submit" disabled={pending}>{pending ? "Ayıklanıyor…" : "Ayıkla"}</Button></div>
          </form>
        )}
        {res && (
          <div className="grid gap-4" aria-label="Önizleme">
            <p className="text-sm text-fg-muted">
              {res.source === "ai" ? "Yapay zekâ ile ayıklandı." : res.aiLimited ? "Bugünkü yapay zekâ hakkın doldu, kurallarla ayıklandı." : res.aiFailed ? "Yapay zekâ yanıt vermedi; kurallarla ayıklandı." : "Kurallarla ayıklandı."} Hata olabilir: işaretle, düzenle, sonra ekle.
              {res.skipped > 0 && ` ${res.skipped} öğe zaten gerçeklerinde olduğu için gösterilmedi.`}
            </p>
            {res.poorPdf && <p role="status" className="text-sm text-warn">Bu PDF tam düzgün okunamadı; sonuçları kontrol et ya da Word (.docx) dosyası yükle.</p>}
            {FACT_KIND_LIST.map((k) => {
              const rows = items.filter((i) => i.kind === k.kind);
              return rows.length ? (
                <section key={k.kind} aria-label={`Taslak: ${k.label}`} className="grid gap-2">
                  <h3 className="caption-mono text-fg-muted">{k.label}</h3>
                  <ul className="grid gap-2">{rows.map((i) => <Row key={i.id} item={i} set={patch(i.id)} />)}</ul>
                </section>
              ) : null;
            })}
            <FormError message={error} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={pending || !chosen.length || invalid} onClick={add}>{pending ? "Ekleniyor…" : `Seçilenleri ekle (${chosen.length})`}</Button>
              <Button type="button" variant="outline" onClick={() => { setRes(null); setItems([]); }}>Vazgeç</Button>
            </div>
            {invalid && <p className="text-sm text-fg-muted">Eksik alanı olan seçili öğeleri düzenle ya da işaretini kaldır.</p>}
          </div>
        )}
      </div>
    </details>
  );
}
