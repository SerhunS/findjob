"use client";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { searchPlaces } from "@/lib/places";
import { cn } from "@/lib/utils";

/**
 * Konum girişi: WAI-ARIA combobox (liste, otomatik tamamlama yok). Yazarken öneri listesi açılır;
 * ↑ ↓ gezer, Enter vurgulananı seçer (vurgu yoksa yazılanı olduğu gibi ekler), Esc kapatır.
 * Seçenekte mousedown odağı input'tan almaz; böylece blur'daki "yazılanı ekle" araya girmez.
 */
export function LocationCombobox({ id, value, onChange, onPick, onSubmit, taken, placeholder }: {
  id: string; value: string; onChange: (v: string) => void; onPick: (label: string) => void; onSubmit: () => void; taken: string[]; placeholder?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const listId = `${id}-oneriler`;
  const takenKeys = taken.map((t) => t.toLocaleLowerCase("tr"));
  const options = open ? searchPlaces(value, 8 + taken.length).filter((p) => !takenKeys.includes(p.label.toLocaleLowerCase("tr"))).slice(0, 8) : [];
  const expanded = options.length > 0;
  const pick = (label: string) => { onPick(label); setOpen(false); setActive(-1); };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!value.trim()) return;
      e.preventDefault();
      if (!expanded) { setOpen(true); setActive(e.key === "ArrowDown" ? 0 : -1); return; }
      const n = options.length;
      setActive((a) => (e.key === "ArrowDown" ? (a + 1) % n : (a - 1 + n) % n));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (expanded && active >= 0) pick(options[active].label);
      else { onSubmit(); setOpen(false); }
    } else if (e.key === "Escape" && expanded) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setActive(-1);
    } else if (e.key === "Tab") setOpen(false);
  };
  return (
    <div className="relative flex-1">
      <Input
        id={id}
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? `${id}-o${active}` : undefined}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        maxLength={60}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={onKeyDown}
        onBlur={() => { setOpen(false); setActive(-1); onSubmit(); }}
      />
      <ul id={listId} role="listbox" aria-label="Konum önerileri" hidden={!expanded} className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-auto rounded-sm border border-line-strong bg-surface py-1 shadow-md">
        {options.map((p, i) => (
          <li
            key={p.label}
            id={`${id}-o${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onMouseMove={() => setActive(i)}
            onClick={() => pick(p.label)}
            className={cn("flex min-h-11 cursor-pointer items-center px-3 text-sm text-fg", i === active && "bg-surface-2")}
          >
            {p.label}
          </li>
        ))}
      </ul>
      <p role="status" className="sr-only">{expanded ? `${options.length} öneri` : ""}</p>
    </div>
  );
}
