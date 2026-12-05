"use client";
import { useActionState } from "react";
import { generateDocs } from "@/app/(app)/ilanlar/actions";
import { Button } from "@/components/ui/button";

/** Birincil eylem: CV (PDF+Word) ve mail üretir. `again`: belgeler zaten var, ikincil görünüm. */
export function GenerateDocsButton({ jobId, again = false }: { jobId: string; again?: boolean }) {
  const [state, action, pending] = useActionState(generateDocs.bind(null, jobId), null);
  return (
    <form action={action} className="grid w-fit gap-1">
      <Button type="submit" size="sm" variant={again ? "outline" : "default"} disabled={pending}>
        {pending ? "Hazırlanıyor…" : again ? "Belgeleri yeniden oluştur" : "Başvuru belgeleri oluştur"}
      </Button>
      {state?.error && <p role="alert" className="max-w-xs text-sm text-bad">{state.error}</p>}
    </form>
  );
}
