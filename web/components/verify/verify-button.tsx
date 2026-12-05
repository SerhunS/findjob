"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { runVerify } from "./actions";

export function VerifyButton({ type, id, label }: { type: "job" | "company"; id: string; label: string }) {
  const [state, run, pending] = useActionState(async () => runVerify(type, id), null as { msg: string } | null);
  return (
    <form action={run} className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={pending}>{pending ? "Doğrulanıyor…" : label}</Button>
      <p role="status" className="text-sm text-fg-muted">{state?.msg}</p>
    </form>
  );
}
