"use client";
import { X } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LocationCombobox } from "@/components/location-combobox";
import { Label } from "@/components/ui/label";
import { cleanTags } from "@/lib/profile-select";
import { cn } from "@/lib/utils";

/** Serbest etiket girişi + hazır seçenekler. Değerler gizli alanlarla forma yazılır. */
export function TagInput({ id, name, label, values, onChange, quick = [], placeholder, suggest }: { id: string; name: string; label: string; values: string[]; onChange: (v: string[]) => void; quick?: string[]; placeholder?: string; suggest?: boolean }) {
  const [text, setText] = React.useState("");
  const add = (v = text) => {
    if (v.trim()) onChange(cleanTags([...values, v]));
    setText("");
  };
  const toggle = (q: string) => onChange(values.includes(q) ? values.filter((v) => v !== q) : cleanTags([...values, q]));
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {values.map((v) => <input key={v} type="hidden" name={name} value={v} />)}
      <div className="flex gap-2">
        {suggest ? (
          <LocationCombobox id={id} value={text} onChange={setText} onPick={add} onSubmit={() => add()} taken={values} placeholder={placeholder} />
        ) : (
          <Input
            id={id}
            value={text}
            placeholder={placeholder}
            maxLength={60}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
            onBlur={() => add()}
          />
        )}
        <Button type="button" variant="outline" onClick={() => add()} aria-label={`${label}: ekle`}>Ekle</Button>
      </div>
      {(quick.length > 0 || values.length > 0) && (
        <ul className="flex flex-wrap gap-2" aria-label={`${label} seçimleri`}>
          {quick.map((q) => (
            <li key={q}>
              <button type="button" aria-pressed={values.includes(q)} onClick={() => toggle(q)} className={cn("min-h-9 rounded-sm border px-3 text-sm", values.includes(q) ? "border-primary bg-primary text-primary-foreground" : "border-dashed border-control text-fg-muted hover:bg-surface-2")}>
                {q}
              </button>
            </li>
          ))}
          {values.filter((v) => !quick.includes(v)).map((v) => (
            <li key={v} className="inline-flex min-h-9 items-center gap-1 rounded-sm border border-line-strong bg-surface pl-3 text-sm">
              {v}
              <button type="button" aria-label={`${v} sil`} onClick={() => onChange(values.filter((x) => x !== v))} className="grid size-9 place-items-center text-fg-muted hover:text-fg">
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
