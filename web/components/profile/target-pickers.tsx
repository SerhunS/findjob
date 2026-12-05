"use client";
import { toggleField, toggleSeniority } from "@/lib/profile-select";
import { ALL_ENGINEERING, ALL_ENGINEERING_LABEL, FIELDS, MAX_FIELDS, SENIORITY, canUseAllEngineering } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";

export type Target = { seniority: string[]; fields: string[] };

function Chip({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-sm border px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50",
        on ? "border-primary bg-primary text-primary-foreground" : "border-control bg-surface text-fg hover:bg-surface-2",
      )}
    >
      {children}
    </button>
  );
}

/** Seçim durumu üstte tutulur: Stajyer kalkınca "Tüm mühendislik" da kalkar. */
export function SeniorityPicker({ value, onChange }: { value: Target; onChange: (t: Target) => void }) {
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-sm font-medium">Deneyim seviyesi <span className="font-normal text-fg-muted">(birden fazla seçebilirsin)</span></legend>
      <div className="flex flex-wrap gap-2">
        {SENIORITY.map((s) => (
          <Chip key={s.id} on={value.seniority.includes(s.id)} onClick={() => onChange({ ...value, ...toggleSeniority(value.seniority, value.fields, s.id) })}>
            {s.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

export function FieldPicker({ value, onChange }: { value: Target; onChange: (t: Target) => void }) {
  const canAll = canUseAllEngineering(value.seniority);
  const full = value.fields.length >= MAX_FIELDS && !value.fields.includes(ALL_ENGINEERING);
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 flex w-full items-baseline justify-between gap-3 text-sm font-medium">
        <span>Alan <span className="font-normal text-fg-muted">(en fazla {MAX_FIELDS})</span></span>
        <span aria-live="polite" className="caption-mono tabular text-fg-muted" data-testid="alan-sayac">{value.fields.length}/{MAX_FIELDS}</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {FIELDS.map((f) => {
          const on = value.fields.includes(f.id);
          return (
            <Chip key={f.id} on={on} disabled={!on && full} onClick={() => onChange({ ...value, fields: toggleField(value.fields, value.seniority, f.id) })}>
              {f.label}
            </Chip>
          );
        })}
      </div>
      <div className="grid gap-1">
        <div>
          <Chip on={value.fields.includes(ALL_ENGINEERING)} disabled={!canAll} onClick={() => onChange({ ...value, fields: toggleField(value.fields, value.seniority, ALL_ENGINEERING) })}>
            {ALL_ENGINEERING_LABEL}
          </Chip>
        </div>
        <p className="text-sm text-fg-muted">{canAll ? "Seçersen diğer alanlar kalkar; tek genel CV hazırlanır." : "Yalnızca Stajyer seçiliyken seçilebilir."}</p>
      </div>
      <p className="text-sm text-fg-muted">Her alan için ayrı bir CV hazırlanır.</p>
    </fieldset>
  );
}

export function TargetHidden({ value }: { value: Target }) {
  return (
    <>
      {value.seniority.map((s) => <input key={s} type="hidden" name="seniority" value={s} />)}
      {value.fields.map((f) => <input key={f} type="hidden" name="fields" value={f} />)}
    </>
  );
}
