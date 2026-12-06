"use client";
import { X } from "lucide-react";
import * as React from "react";
import { LocationCombobox } from "@/components/location-combobox";
import { Label } from "@/components/ui/label";
import { codeLabel, labelCode } from "@/lib/places";

/** GET formu için konum seçici: öneri listesinden seçilen yerler kodla (gizli alanlar) gönderilir; serbest metin gönderilmez. */
export function PlaceFilter({ id, name, label, defaultCodes, placeholder }: { id: string; name: string; label: string; defaultCodes: string[]; placeholder?: string }) {
  const [codes, setCodes] = React.useState(defaultCodes);
  const [text, setText] = React.useState("");
  const add = (l = text) => {
    const c = labelCode(l);
    if (c) setCodes((xs) => (xs.includes(c) ? xs : [...xs, c]));
    if (c) setText("");
  };
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {codes.map((c) => <input key={c} type="hidden" name={name} value={c} />)}
      <LocationCombobox id={id} value={text} onChange={setText} onPick={add} onSubmit={() => add()} taken={codes.map((c) => codeLabel(c) ?? c)} placeholder={placeholder} />
      {codes.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={`${label} seçimleri`}>
          {codes.map((c) => (
            <li key={c} className="inline-flex min-h-9 items-center gap-1 rounded-sm border border-line-strong bg-surface pl-3 text-sm">
              {codeLabel(c) ?? c}
              <button type="button" aria-label={`${codeLabel(c) ?? c} sil`} onClick={() => setCodes(codes.filter((x) => x !== c))} className="grid size-9 place-items-center text-fg-muted hover:text-fg">
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
