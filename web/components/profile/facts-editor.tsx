"use client";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { deleteFact, saveFact } from "@/app/(app)/profil/actions";
import { CvImport } from "@/components/profile/cv-import";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FACT_KIND_LIST, FACT_SPECS, SINGLE_KINDS, completenessLine, factCounts, factSummary, factToForm, type FactKind } from "@/lib/facts";

export type FactRow = { id: string; kind: FactKind; data: unknown };
type Editing = { kind: FactKind; fact?: FactRow };

/** Bir türün alanları (kaydetme formu ve CV önizlemesi ortak kullanır). onChange verilirse değerler yukarı bildirilir. */
export function FactFields({ kind, init, idPrefix = "fact", onChange }: { kind: FactKind; init: Record<string, string>; idPrefix?: string; onChange?: (key: string, value: string) => void }) {
  return (
    <>
      {FACT_SPECS[kind].map((s) => {
        const id = `${idPrefix}-${s.key}`;
        const common = { id, name: s.key, defaultValue: init[s.key] ?? "", required: s.required, maxLength: s.type === "textarea" ? s.max : undefined, onChange: onChange && ((e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(s.key, e.target.value)) };
        return (
          <div key={s.key} className="grid gap-1.5">
            <Label htmlFor={id}>{s.label}{!s.required && <span className="font-normal text-fg-muted"> (isteğe bağlı)</span>}</Label>
            {s.type === "textarea" || s.type === "lines" || s.type === "list" ? (
              <Textarea {...common} rows={s.type === "lines" ? 4 : 3} />
            ) : (
              <Input {...common} type={s.type === "month" ? "month" : s.type === "url" ? "url" : "text"} maxLength={s.max} />
            )}
            {s.hint && <p className="text-sm text-fg-muted">{s.hint}</p>}
          </div>
        );
      })}
    </>
  );
}

function FactForm({ editing, onDone }: { editing: Editing; onDone: () => void }) {
  const { kind, fact } = editing;
  const init = fact ? factToForm(kind, fact.data) : {};
  const [state, action, pending] = React.useActionState(async (prev: Awaited<ReturnType<typeof saveFact>>, fd: FormData) => {
    const r = await saveFact(prev, fd);
    if (r?.ok) onDone();
    return r;
  }, null);
  const title = FACT_KIND_LIST.find((k) => k.kind === kind)!.label;
  return (
    <form action={action} aria-label={`${title} ${fact ? "düzenle" : "ekle"}`} className="grid gap-4 border border-line-strong bg-surface p-4">
      <h3 className="text-base font-semibold">{title} {fact ? "düzenle" : "ekle"}</h3>
      <input type="hidden" name="kind" value={kind} />
      {fact && <input type="hidden" name="id" value={fact.id} />}
      <FactFields kind={kind} init={init} />
      <FormError message={state?.error ?? null} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Kaydediliyor…" : "Kaydet"}</Button>
        <Button type="button" variant="outline" onClick={onDone}>Vazgeç</Button>
      </div>
    </form>
  );
}

/** Gerçekler: türe göre grupla, ekle / düzenle / sil. Hem başlangıçta hem /profil/gercekler'de. */
export function FactsEditor({ facts, cv }: { facts: FactRow[]; cv?: { aiAvailable: boolean } }) {
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const counts = factCounts(facts.map((f) => f.kind));
  return (
    <div className="grid gap-6">
      {cv && <CvImport aiAvailable={cv.aiAvailable} defaultOpen={facts.length === 0} />}
      <p data-testid="tamamlanma" className="caption-mono tabular text-fg-muted">{completenessLine(facts.map((f) => f.kind))}</p>
      <div role="group" aria-label="Yeni gerçek ekle" className="flex flex-wrap gap-2">
        {FACT_KIND_LIST.map((k) => {
          const n = counts[k.kind];
          // Özet ve iletişim tek kayıttır: doluysa düzenlenir.
          const summary = SINGLE_KINDS.includes(k.kind) ? facts.find((f) => f.kind === k.kind) : undefined;
          const edit = "edit" in k ? k.edit : k.add;
          return (
            <Button
              key={k.kind}
              type="button"
              variant="outline"
              size="sm"
              data-filled={n > 0}
              aria-label={summary ? edit : n ? `${k.add} (${n} kayıtlı)` : k.add}
              className={n ? "border-primary bg-surface-2 font-semibold" : undefined}
              onClick={() => setEditing(summary ? { kind: k.kind, fact: summary } : { kind: k.kind })}
            >
              {n ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
              {summary ? edit : n ? `${k.label} (${n})` : k.add}
            </Button>
          );
        })}
      </div>
      {editing && <FactForm key={editing.fact?.id ?? editing.kind} editing={editing} onDone={() => setEditing(null)} />}
      {facts.length === 0 && !editing && <p className="border border-dashed border-line-strong p-4 text-sm text-fg-muted">Henüz bir şey eklemedin. CV ve mailler yalnızca buraya yazdıklarından üretilir.</p>}
      {FACT_KIND_LIST.map((k) => {
        const rows = facts.filter((f) => f.kind === k.kind);
        if (!rows.length) return null;
        return (
          <section key={k.kind} aria-label={k.label} className="grid gap-2">
            <h3 className="caption-mono text-fg-muted">{k.label}</h3>
            <ul className="grid gap-2">
              {rows.map((f) => {
                const s = factSummary(f.kind, f.data);
                return (
                  <li key={f.id} className="flex items-start justify-between gap-3 border border-line bg-surface p-3">
                    <div className="min-w-0">
                      <p className="break-words font-medium">{s.title}</p>
                      {s.sub && <p className="break-words text-sm text-fg-muted">{s.sub}</p>}
                    </div>
                    <div className="flex shrink-0">
                      <Button type="button" variant="ghost" size="icon" aria-label={`Düzenle: ${s.title}`} onClick={() => setEditing({ kind: f.kind, fact: f })}><Pencil aria-hidden="true" /></Button>
                      <form action={deleteFact}>
                        <input type="hidden" name="id" value={f.id} />
                        <Button type="submit" variant="ghost" size="icon" aria-label={`Sil: ${s.title}`}><Trash2 aria-hidden="true" /></Button>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
