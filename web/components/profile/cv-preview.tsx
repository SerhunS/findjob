"use client";
import * as React from "react";
import { GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cvParts, type Block, type CvDoc } from "@/lib/cv-doc";
import { SECTION_LABEL, moveTo, normalizeSectionOrder, type SectionKey } from "@/lib/cv-order";
import type { CvMarks } from "@/lib/cv-tailor";

// CV şablonunun HTML karşılığı (lib/cv-render ile aynı ölçüler, pt cinsinden). Belge önizlemesidir:
// kâğıt her temada beyaz, metin siyah (--paper / --ink). Sayfa 210 mm genişliğinde çizilir, kapsayıcıya sığacak kadar küçültülür.
const pt = (twip: number) => `${twip / 20}pt`;

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MARK = "bg-paper-hl text-ink";

/** İlana özel CV: eklenen beceri adları metinde yeşil vurgulanır (sözcük sınırıyla: "Go", "Google"da vurgulanmaz). */
function Txt({ s, add }: { s: string; add?: string[] }) {
  if (!add?.length) return <>{s}</>;
  const parts = s.split(new RegExp(`(?<![\\p{L}\\p{N}])(${add.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "iu"));
  return <>{parts.map((x, i) => (i % 2 ? <mark key={i} data-testid="cv-ekle" className={MARK}>{x}</mark> : x))}</>;
}
/** Yeniden yazılmış metin (madde, başlık satırı): tamamı yeşil vurgulu. */
const Changed = ({ s, marks, children }: { s: string; marks?: CvMarks; children?: React.ReactNode }) =>
  marks?.text?.includes(s) ? <mark data-testid="cv-degisen" className={MARK}>{s}</mark> : <>{children ?? s}</>;
const Up = () => <span data-testid="cv-yukari" title="İlana göre öne alındı" aria-label="Öne alındı" className="mr-1 font-bold text-paper-mark">↑</span>;

function Para({ b, marks }: { b: Block; marks?: CvMarks }) {
  const row = "flex items-baseline justify-between gap-3";
  const up = (name: string) => !!name && !!marks?.up.includes(name) && <Up />;
  switch (b.t) {
    case "name":
      return <p data-t={b.t} className="break-words text-center font-bold" style={{ fontSize: "18pt", marginBottom: "1pt" }}>{b.a}</p>;
    case "headline":
      return <p data-t={b.t} className="text-center font-bold" style={{ fontSize: "10.5pt", marginBottom: "1pt" }}><Changed s={b.a} marks={marks} /></p>;
    case "contact":
      return <p data-t={b.t} className="break-words text-center" style={{ fontSize: "8pt" }}>{b.a}</p>;
    case "heading":
      return <p data-t={b.t} className="border-b border-ink text-center font-bold" style={{ fontSize: "10pt", margin: "10pt 0 4pt", paddingBottom: "1pt", borderBottomWidth: "0.75pt" }}>{b.a}</p>;
    case "body":
      return <p data-t={b.t} className="break-words">{marks?.summary && b.a === marks.summary ? <mark data-testid="cv-ozet" className={MARK}>{b.a}</mark> : b.a}</p>;
    case "entry":
      return <p data-t={b.t} className={`${row} font-bold`} style={{ marginTop: pt(b.before ?? 20) }}><span>{up(b.a)}{b.a}</span><span className="font-normal">{b.b}</span></p>;
    case "entryTitle":
      return <p data-t={b.t} className={row}><i>{b.a}</i><span>{b.b}</span></p>;
    case "project":
      return <p data-t={b.t} className={row} style={{ marginTop: pt(b.before ?? 20) }}><b>{up(b.a)}{b.a}</b><i><Txt s={b.b ?? ""} add={marks?.add} /></i></p>;
    case "bullet":
      return <p data-t={b.t} className="relative break-words" style={{ paddingLeft: "15pt", marginBottom: "2pt" }}><span aria-hidden="true" className="absolute" style={{ left: "5pt" }}>•</span>{up(b.a)}<Changed s={b.a} marks={marks}><Txt s={b.a} add={marks?.add} /></Changed></p>;
    case "skill":
      return <p data-t={b.t} className="break-words" style={{ marginBottom: "2.5pt" }}><b>{up(b.a.replace(/:$/, ""))}{b.a}</b><Txt s={b.b ?? ""} add={marks?.add} /></p>;
  }
}

/** `corner`: önizleme başlığının sağ üst köşesine konan düğme (ör. eski/yeni CV geçişi); kâğıdın üstüne binmez.
 * `onReorder`: verilirse bölümler seçilebilir/sürüklenebilir olur (yeni bölüm sırası döner); `onReset`: varsayılan sıraya dön. */
export function CvPreview({ cv, title = "Genel CV önizlemesi", marks, corner, onReorder, onReset }: { cv: CvDoc; title?: string; marks?: CvMarks; corner?: React.ReactNode; onReorder?: (order: SectionKey[]) => void; onReset?: () => void }) {
  const parts = cvParts(cv);
  const full = normalizeSectionOrder(cv.order);
  const shown = parts.sections.map((x) => x.key);
  const [selRaw, setSel] = React.useState<SectionKey | null>(null);
  const [over, setOver] = React.useState<SectionKey | null>(null);
  const [live, setLive] = React.useState("");
  const drag = React.useRef<SectionKey | null>(null);
  const [dragging, setDragging] = React.useState<SectionKey | null>(null); // ref'in çizim için yansıması
  const refocus = React.useRef<SectionKey | null>(null);
  const nodes = React.useRef(new Map<SectionKey, HTMLElement>());
  const editable = !!onReorder;
  const sel = editable ? selRaw : null;
  const idx = sel ? shown.indexOf(sel) : -1;
  const place = (key: SectionKey, target: SectionKey) => {
    if (key === target) return;
    onReorder?.(moveTo(full, key, target));
    setLive(`${SECTION_LABEL[key]} taşındı.`);
    refocus.current = key;
  };
  const step = (key: SectionKey, d: -1 | 1) => {
    const t = shown[shown.indexOf(key) + d];
    if (t) place(key, t);
  };
  // Sıra değişince DOM düğümü yer değiştirir; odak seçili bölümde kalsın.
  React.useEffect(() => {
    if (refocus.current) nodes.current.get(refocus.current)?.focus();
    refocus.current = null;
  }, [cv.order]);
  const [open, setOpen] = React.useState(false);
  const outer = React.useRef<HTMLDivElement>(null);
  const paper = React.useRef<HTMLDivElement>(null);
  const [fit, setFit] = React.useState({ s: 1, w: 0, h: 0 });
  React.useLayoutEffect(() => {
    const measure = () => {
      const o = outer.current, p = paper.current;
      if (!o || !p) return;
      const s = Math.min(1, o.clientWidth / p.offsetWidth);
      setFit({ s, w: p.offsetWidth * s, h: p.offsetHeight * s });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (outer.current) ro.observe(outer.current);
    if (paper.current) ro.observe(paper.current);
    return () => ro.disconnect();
  }, []);
  return (
    <section aria-label="CV önizlemesi" data-testid="cv-onizleme" className="grid gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="caption-mono text-fg-muted">{title}</h2>
        <div className="flex items-center gap-3">
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-sm underline underline-offset-4 md:hidden">{open ? "Küçült" : "Büyüt"}</button>
          {corner}
        </div>
      </div>
      {editable && (
        <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="cv-bolum-arac">
          <span className="text-fg-muted">{sel ? <>Seçili: <b className="text-fg">{SECTION_LABEL[sel]}</b></> : "Taşımak için CV’deki bir bölümü seç ya da sürükle."}</span>
          {sel && (
            <>
              <Button type="button" size="sm" variant="outline" data-testid="cv-bolum-yukari" disabled={idx <= 0} onClick={() => step(sel, -1)}>Yukarı taşı</Button>
              <Button type="button" size="sm" variant="outline" data-testid="cv-bolum-asagi" disabled={idx < 0 || idx >= shown.length - 1} onClick={() => step(sel, 1)}>Aşağı taşı</Button>
            </>
          )}
          {cv.customOrder && onReset && <Button type="button" size="sm" variant="ghost" data-testid="cv-bolum-sifirla" onClick={onReset}>Varsayılan sıraya dön</Button>}
          <span aria-live="polite" className="sr-only">{live}</span>
        </div>
      )}
      {/* Dar ekranda küçük resim: yalnız sayfanın üstü görünür, dokununca açılır. */}
      <div ref={outer} className={`border border-line-strong bg-surface-2 p-2 ${open ? "" : "max-h-60 overflow-hidden md:max-h-none"}`} onClick={() => !open && setOpen(true)}>
        <div className="mx-auto" style={{ width: fit.w || undefined, height: fit.h || undefined }}>
          <div ref={paper} aria-label="CV sayfası" className="origin-top-left bg-paper text-ink" style={{ width: "210mm", minHeight: "297mm", padding: "36pt 42.5pt", fontFamily: 'Arial, "Liberation Sans", Helvetica, sans-serif', fontSize: "10pt", lineHeight: 1.15, transform: `scale(${fit.s})` }}>
            {parts.head.map((b, i) => <Para key={i} b={b} marks={marks} />)}
            {parts.sections.map(({ key, blocks }) => {
              if (!editable) return blocks.map((b, i) => <Para key={`${key}${i}`} b={b} marks={marks} />);
              const selected = sel === key;
              const from = dragging ? shown.indexOf(dragging) : -1;
              const line = over === key && dragging && dragging !== key ? (from > shown.indexOf(key) ? "before" : "after") : null;
              // shortcut: bölüm kutusu role=group + tabIndex; Enter/Boşluk seçer, Alt+↑/↓ taşır, Esc bırakır.
              return (
                <div
                  key={key}
                  ref={(n) => { if (n) nodes.current.set(key, n); else nodes.current.delete(key); }}
                  role="group"
                  tabIndex={0}
                  draggable
                  data-testid="cv-bolum"
                  data-section={key}
                  data-selected={selected}
                  aria-label={`${SECTION_LABEL[key]} bölümü${selected ? ", seçili" : ""}`}
                  onClick={() => setSel(selected ? null : key)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); step(key, e.key === "ArrowUp" ? -1 : 1); }
                    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(selected ? null : key); }
                    else if (e.key === "Escape" && selected) { e.stopPropagation(); setSel(null); }
                  }}
                  onDragStart={(e) => { drag.current = key; setDragging(key); setSel(key); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", key); }}
                  onDragEnd={() => { drag.current = null; setDragging(null); setOver(null); }}
                  onDragOver={(e) => { if (drag.current) { e.preventDefault(); setOver(key); } }}
                  onDragLeave={() => setOver((o) => (o === key ? null : o))}
                  onDrop={(e) => { e.preventDefault(); const d = drag.current; drag.current = null; setDragging(null); setOver(null); if (d) place(d, key); }}
                  className={`group relative cursor-pointer outline-offset-2 hover:outline hover:outline-1 hover:outline-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${selected ? "outline outline-2 outline-accent" : ""}`}
                >
                  <span aria-hidden="true" className={`absolute right-0 top-0 z-10 items-center gap-1 border border-line-strong bg-surface px-1 text-fg ${selected ? "flex" : "hidden group-hover:flex"}`} style={{ fontSize: "8pt" }}><GripVertical className="size-3 cursor-grab" />{SECTION_LABEL[key]}</span>
                  {line && <span aria-hidden="true" data-testid="cv-birak" className={`absolute inset-x-0 z-10 h-1 bg-accent ${line === "before" ? "-top-1" : "-bottom-1"}`} />}
                  {blocks.map((b, i) => <Para key={i} b={b} marks={marks} />)}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
