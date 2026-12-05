"use client";
import { Eye, EyeOff } from "lucide-react";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PasswordField({ id, label, autoComplete, hint, minLength }: { id: string; label: string; autoComplete: "current-password" | "new-password"; hint?: string; minLength?: number }) {
  const [show, setShow] = React.useState(false);
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input id={id} name="password" type={show ? "text" : "password"} autoComplete={autoComplete} required minLength={minLength} className="pr-12" aria-describedby={hint ? `${id}-hint` : undefined} spellCheck={false} />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? "Şifreyi gizle" : "Şifreyi göster"}
          aria-pressed={show}
          className="absolute right-0 top-0 grid size-11 place-items-center text-fg-muted hover:text-fg"
        >
          {show ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="text-sm text-fg-muted">{hint}</p>}
    </div>
  );
}
