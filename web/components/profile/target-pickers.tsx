"use client";
import { toggleField, toggleSeniority } from "@/lib/profile-select";
import { allFieldsLabel, ALL_ENGINEERING, FIELDS, MAX_FIELDS, PROFESSIONS, professionOf, SENIORITY } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";

export type Target = { seniority: string[]; profession: string; fields: string[] };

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

/** Seçim durumu üstte tutulur. */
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

/** Meslek seçimi (alanların üstünde). Şimdilik tek meslek var; seçenekler lib/taxonomy PROFESSIONS'tan gelir. */
export function ProfessionSelect({ value, onChange }: { value: Target; onChange: (t: Target) => void }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor="meslek" className="text-sm font-medium">Meslek</label>
      <select
        id="meslek"
        value={value.profession}
        onChange={(e) => onChange({ ...value, profession: e.target.value, fields: [] })}
        className="h-11 w-full rounded-sm border border-control bg-surface px-3 text-base text-fg"
      >
        {PROFESSIONS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <p className="text-sm text-fg-muted">Seçtiğin meslekteki alanları görürsün; başka meslek ilanları listelenmez. Diğer meslekler yakında eklenecek.</p>
    </div>
  );
}

export function FieldPicker({ value, onChange }: { value: Target; onChange: (t: Target) => void }) {
  const full = value.fields.length >= MAX_FIELDS && !value.fields.includes(ALL_ENGINEERING);
  const own = professionOf(value.profession).fields as readonly string[];
  return (
    <div className="grid gap-6">
      <ProfessionSelect value={value} onChange={onChange} />
      <fieldset className="grid gap-3">
        <legend className="mb-1 flex w-full items-baseline justify-between gap-3 text-sm font-medium">
          <span>Alan <span className="font-normal text-fg-muted">(en fazla {MAX_FIELDS})</span></span>
          <span aria-live="polite" className="caption-mono tabular text-fg-muted" data-testid="alan-sayac">{value.fields.length}/{MAX_FIELDS}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {FIELDS.filter((f) => own.includes(f.id)).map((f) => {
            const on = value.fields.includes(f.id);
            return (
              <Chip key={f.id} on={on} disabled={!on && full} onClick={() => onChange({ ...value, fields: toggleField(value.fields, f.id) })}>
                {f.label}
              </Chip>
            );
          })}
        </div>
        <div className="grid gap-1">
          <div>
            <Chip on={value.fields.includes(ALL_ENGINEERING)} onClick={() => onChange({ ...value, fields: toggleField(value.fields, ALL_ENGINEERING) })}>
              {allFieldsLabel(value.profession)}
            </Chip>
          </div>
          <p className="text-sm text-fg-muted">Seçersen diğer alanlar kalkar; mesleğin tüm alanları aranır ve tek genel CV hazırlanır.</p>
        </div>
        <p className="text-sm text-fg-muted">Her alan için ayrı bir CV hazırlanır.</p>
      </fieldset>
    </div>
  );
}

export function TargetHidden({ value }: { value: Target }) {
  return (
    <>
      <input type="hidden" name="profession" value={value.profession} />
      {value.seniority.map((s) => <input key={s} type="hidden" name="seniority" value={s} />)}
      {value.fields.map((f) => <input key={f} type="hidden" name="fields" value={f} />)}
    </>
  );
}
