"use client";
import * as React from "react";
import { cvBlocks, type Block, type CvDoc } from "@/lib/cv-doc";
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

/** `corner`: önizleme başlığının sağ üst köşesine konan düğme (ör. eski/yeni CV geçişi); kâğıdın üstüne binmez. */
export function CvPreview({ cv, title = "Genel CV önizlemesi", marks, corner }: { cv: CvDoc; title?: string; marks?: CvMarks; corner?: React.ReactNode }) {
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
      {/* Dar ekranda küçük resim: yalnız sayfanın üstü görünür, dokununca açılır. */}
      <div ref={outer} className={`border border-line-strong bg-surface-2 p-2 ${open ? "" : "max-h-60 overflow-hidden md:max-h-none"}`} onClick={() => !open && setOpen(true)}>
        <div className="mx-auto" style={{ width: fit.w || undefined, height: fit.h || undefined }}>
          <div ref={paper} aria-label="CV sayfası" className="origin-top-left bg-paper text-ink" style={{ width: "210mm", minHeight: "297mm", padding: "36pt 42.5pt", fontFamily: 'Arial, "Liberation Sans", Helvetica, sans-serif', fontSize: "10pt", lineHeight: 1.15, transform: `scale(${fit.s})` }}>
            {cvBlocks(cv).map((b, i) => <Para key={i} b={b} marks={marks} />)}
          </div>
        </div>
      </div>
    </section>
  );
}
