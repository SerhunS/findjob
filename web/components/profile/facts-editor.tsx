"use client";
import { Check, ChevronDown, ChevronUp, GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { deleteFact, saveCvOrder, saveFact } from "@/app/(app)/profil/actions";
import { CvImport } from "@/components/profile/cv-import";
import { FormError } from "@/components/auth/form-error";
import { CvPreview } from "@/components/profile/cv-preview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { buildCvDoc } from "@/lib/cv-doc";
import { SECTION_LABEL, moveTo, normalizeSectionOrder, orderItems, type SectionKey } from "@/lib/cv-order";
import { ALL_ENGINEERING } from "@/lib/taxonomy";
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

type Drag = { t: "s" | "i"; id: string; kind?: string } | null;

/**
 * Gerçekler: türe göre grupla, ekle / düzenle / sil. Hem başlangıçta hem /profil/gercekler'de.
 * `order` verilirse (yalnız Gerçekler sayfası) üstte canlı CV önizlemesi ve bölüm/kayıt sıralaması (sürükle-bırak + yukarı/aşağı) açılır; bu sıra genel CV'dir.
 */
export function FactsEditor({ facts, cv, order }: { facts: FactRow[]; cv?: { aiAvailable: boolean }; order?: { name: string; sections: string[] | null } }) {
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const [sections, setSections] = React.useState<SectionKey[]>(() => normalizeSectionOrder(order?.sections));
  const [ids, setIds] = React.useState<string[]>([]); // kayıt sırası geçersiz kılması; boşken sunucu sırası
  const [live, setLive] = React.useState("");
  const drag = React.useRef<Drag>(null);
  const counts = factCounts(facts.map((f) => f.kind));
  const ordered = React.useMemo(() => orderItems(facts, ids), [facts, ids]);
  const cvDoc = React.useMemo(() => (order ? buildCvDoc({ name: order.name, facts: ordered, field: ALL_ENGINEERING }, { sectionOrder: sections }) : null), [order, ordered, sections]);

  // İyimser güncelleme: önce ekranda, sonra sunucuda; hata olursa eski sıra geri gelir.
  // shortcut: ardışık hızlı taşımalarda bir önceki kayıt başarısız olursa geri alma son duruma dönmeyebilir.
  const commit = async (nextSections: SectionKey[], nextIds: string[], msg: string) => {
    const prev = { sections, ids };
    setSections(nextSections);
    setIds(nextIds);
    setLive(msg);
    const r = await saveCvOrder(nextSections, nextIds).catch(() => ({ error: "Bağlantı hatası." }));
    if (r?.error) {
      setSections(prev.sections);
      setIds(prev.ids);
      toast.error(`Sıra kaydedilemedi: ${r.error}`);
    }
  };
  const visible = sections.filter((k) => counts[k] > 0);
  const moveSection = (key: SectionKey, targetKey: SectionKey) => {
    const next = moveTo(sections, key, targetKey);
    void commit(next, ordered.map((f) => f.id), `${SECTION_LABEL[key]} bölümü ${next.filter((k) => counts[k] > 0).indexOf(key) + 1}. sıraya taşındı`);
  };
  const moveItem = (kind: string, id: string, targetId: string) => {
    const next = moveTo(ordered.map((f) => f.id), id, targetId);
    const pos = next.filter((x) => ordered.find((f) => f.id === x)?.kind === kind).indexOf(id) + 1;
    void commit(sections, next, `${factSummary(kind, ordered.find((f) => f.id === id)?.data).title} ${pos}. sıraya taşındı`);
  };
  const dnd = (t: "s" | "i", id: string, kind?: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.stopPropagation();
      drag.current = { t, id, kind };
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", id);
    },
    onDragEnd: () => (drag.current = null),
  });
  const drop = (t: "s" | "i", id: string, kind?: string) => ({
    onDragOver: (e: React.DragEvent) => {
      const d = drag.current;
      if (d && d.t === t && d.kind === kind && d.id !== id) e.preventDefault();
    },
    onDrop: (e: React.DragEvent) => {
      const d = drag.current;
      if (!d || d.t !== t || d.kind !== kind || d.id === id) return;
      e.preventDefault();
      drag.current = null;
      if (t === "s") moveSection(d.id as SectionKey, id as SectionKey);
      else moveItem(kind!, d.id, id);
    },
  });
  const groups = [{ kind: "contact" as FactKind, sortable: false }, ...sections.map((k) => ({ kind: k as FactKind, sortable: true })), { kind: "link" as FactKind, sortable: false }];

  return (
    <div className="grid gap-6">
      {cv && <CvImport aiAvailable={cv.aiAvailable} defaultOpen={facts.length === 0} />}
      {cvDoc && <CvPreview cv={cvDoc} />}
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
      {order && facts.length > 1 && <p className="text-sm text-fg-muted">Bölümleri ve kayıtları sürükleyerek ya da yukarı/aşağı düğmeleriyle sırala; bu sıra genel CV’n olur.</p>}
      <div aria-live="polite" className="sr-only">{live}</div>
      {groups.map(({ kind, sortable }) => {
        const rows = ordered.filter((f) => f.kind === kind);
        if (!rows.length) return null;
        const label = sortable ? SECTION_LABEL[kind as SectionKey] : FACT_KIND_LIST.find((k) => k.kind === kind)!.label;
        const canSort = !!order && sortable;
        const si = visible.indexOf(kind as SectionKey);
        return (
          <section key={kind} aria-label={label} className="grid gap-2" {...(canSort ? drop("s", kind) : {})}>
            <div className="flex items-center gap-1" {...(canSort ? dnd("s", kind) : {})}>
              {canSort && <GripVertical aria-hidden="true" className="size-4 shrink-0 cursor-grab text-fg-muted" />}
              <h3 className="caption-mono flex-1 text-fg-muted">{label}</h3>
              {canSort && (
                <>
                  <Button type="button" variant="ghost" size="icon" aria-label={`${label} bölümünü yukarı taşı`} disabled={si <= 0} onClick={() => moveSection(kind as SectionKey, visible[si - 1])}><ChevronUp aria-hidden="true" /></Button>
                  <Button type="button" variant="ghost" size="icon" aria-label={`${label} bölümünü aşağı taşı`} disabled={si < 0 || si >= visible.length - 1} onClick={() => moveSection(kind as SectionKey, visible[si + 1])}><ChevronDown aria-hidden="true" /></Button>
                </>
              )}
            </div>
            <ul className="grid gap-2">
              {rows.map((f, i) => {
                const s = factSummary(f.kind, f.data);
                return (
                  <li key={f.id} data-testid="gercek-satiri" className="flex items-start justify-between gap-3 border border-line bg-surface p-3" {...(canSort ? { ...dnd("i", f.id, kind), ...drop("i", f.id, kind) } : {})}>
                    {canSort && rows.length > 1 && <GripVertical aria-hidden="true" data-testid="tutamac" className="mt-0.5 size-4 shrink-0 cursor-grab text-fg-muted" />}
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium">{s.title}</p>
                      {s.sub && <p className="break-words text-sm text-fg-muted">{s.sub}</p>}
                    </div>
                    <div className="flex shrink-0">
                      {canSort && rows.length > 1 && (
                        <>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Yukarı taşı: ${s.title}`} disabled={i === 0} onClick={() => moveItem(kind, f.id, rows[i - 1].id)}><ChevronUp aria-hidden="true" /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Aşağı taşı: ${s.title}`} disabled={i === rows.length - 1} onClick={() => moveItem(kind, f.id, rows[i + 1].id)}><ChevronDown aria-hidden="true" /></Button>
                        </>
                      )}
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
