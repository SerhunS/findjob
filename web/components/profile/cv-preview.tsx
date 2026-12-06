"use client";
import * as React from "react";
import { cvBlocks, type Block, type CvDoc } from "@/lib/cv-doc";

// CV şablonunun HTML karşılığı (lib/cv-render ile aynı ölçüler, pt cinsinden). Belge önizlemesidir:
// kâğıt her temada beyaz, metin siyah (--paper / --ink). Sayfa 210 mm genişliğinde çizilir, kapsayıcıya sığacak kadar küçültülür.
const pt = (twip: number) => `${twip / 20}pt`;

function Para({ b }: { b: Block }) {
  const row = "flex items-baseline justify-between gap-3";
  switch (b.t) {
    case "name":
      return <p data-t={b.t} className="break-words text-center font-bold" style={{ fontSize: "18pt", marginBottom: "1pt" }}>{b.a}</p>;
    case "headline":
      return <p data-t={b.t} className="text-center font-bold" style={{ fontSize: "10.5pt", marginBottom: "1pt" }}>{b.a}</p>;
    case "contact":
      return <p data-t={b.t} className="break-words text-center" style={{ fontSize: "8pt" }}>{b.a}</p>;
    case "heading":
      return <p data-t={b.t} className="border-b border-ink text-center font-bold" style={{ fontSize: "10pt", margin: "10pt 0 4pt", paddingBottom: "1pt", borderBottomWidth: "0.75pt" }}>{b.a}</p>;
    case "body":
      return <p data-t={b.t} className="break-words">{b.a}</p>;
    case "entry":
      return <p data-t={b.t} className={`${row} font-bold`} style={{ marginTop: pt(b.before ?? 20) }}><span>{b.a}</span><span className="font-normal">{b.b}</span></p>;
    case "entryTitle":
      return <p data-t={b.t} className={row}><i>{b.a}</i><span>{b.b}</span></p>;
    case "project":
      return <p data-t={b.t} className={row} style={{ marginTop: pt(b.before ?? 20) }}><b>{b.a}</b><i>{b.b}</i></p>;
    case "bullet":
      return <p data-t={b.t} className="relative break-words" style={{ paddingLeft: "15pt", marginBottom: "2pt" }}><span aria-hidden="true" className="absolute" style={{ left: "5pt" }}>•</span>{b.a}</p>;
    case "skill":
      return <p data-t={b.t} className="break-words" style={{ marginBottom: "2.5pt" }}><b>{b.a}</b>{b.b}</p>;
  }
}

export function CvPreview({ cv }: { cv: CvDoc }) {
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
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="caption-mono text-fg-muted">Genel CV önizlemesi</h2>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-sm underline underline-offset-4 md:hidden">{open ? "Küçült" : "Büyüt"}</button>
      </div>
      {/* Dar ekranda küçük resim: yalnız sayfanın üstü görünür, dokununca açılır. */}
      <div ref={outer} className={`border border-line-strong bg-surface-2 p-2 ${open ? "" : "max-h-60 overflow-hidden md:max-h-none"}`} onClick={() => !open && setOpen(true)}>
        <div className="mx-auto" style={{ width: fit.w || undefined, height: fit.h || undefined }}>
          <div ref={paper} aria-label="CV sayfası" className="origin-top-left bg-paper text-ink" style={{ width: "210mm", minHeight: "297mm", padding: "36pt 42.5pt", fontFamily: 'Arial, "Liberation Sans", Helvetica, sans-serif', fontSize: "10pt", lineHeight: 1.15, transform: `scale(${fit.s})` }}>
            {cvBlocks(cv).map((b, i) => <Para key={i} b={b} />)}
          </div>
        </div>
      </div>
    </section>
  );
}
