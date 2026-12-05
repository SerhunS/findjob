"use client";
import { useActionState } from "react";
import { generateGeneral, type GenState } from "@/app/(app)/firmalar/[id]/actions";
import { Button } from "@/components/ui/button";

export function GenerateGeneralButton({ companyId, again }: { companyId: string; again: boolean }) {
  const [state, action, pending] = useActionState(generateGeneral.bind(null, companyId), null as GenState);
  return (
    <form action={action} className="grid w-fit gap-1">
      <Button type="submit" size="sm" variant={again ? "outline" : "default"} disabled={pending}>
        {pending ? "Hazırlanıyor…" : again ? "Genel başvuru belgelerini yenile" : "Genel başvuru belgelerini hazırla"}
      </Button>
      {state?.error && <p role="alert" className="max-w-xs text-sm text-bad">{state.error}</p>}
    </form>
  );
}
