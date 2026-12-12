"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

export type FieldCount = { id: string; label: string; count: number };

/** Hero'daki alan seçici: seçilen alanın açık ilan sayısını gösterir ve koltuğu bir tur çevirir. */
export function FieldPicker({ fields, showCounts }: { fields: FieldCount[]; showCounts: boolean }) {
  const [sel, setSel] = React.useState(fields[0]?.id);
  const cur = fields.find((f) => f.id === sel) ?? fields[0];
  if (!cur) return null;
  return (
    <div className="lg:text-right">
      <p className="text-sm font-semibold" id="alan-sec">Alan seç</p>
      {showCounts && (
        <p className="mt-1 text-sm" aria-live="polite">
          <span className="tabular font-serif text-3xl font-semibold">{cur.count.toLocaleString("tr-TR")}</span> açık {cur.label} ilanı
        </p>
      )}
      <div role="group" aria-labelledby="alan-sec" className="mt-3 flex flex-wrap gap-2 lg:justify-end">
        {fields.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.id === cur.id}
            onClick={() => {
              setSel(f.id);
              window.dispatchEvent(new CustomEvent("fj:spin"));
            }}
            className={cn(
              "min-h-11 rounded-full border-[1.5px] border-fg px-4 text-sm font-semibold transition-colors",
              f.id === cur.id ? "bg-fg text-bg" : "hover:bg-surface",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}
