"use client";
import * as React from "react";
import { ArrowSubmit } from "@/components/arrow-button";
import { SummaryTable } from "@/components/admin/summary-table";
import { scanNowAction, type ScanState } from "@/app/(app)/admin/tarama/actions";

export function ScanNow() {
  const [state, action, pending] = React.useActionState<ScanState>(scanNowAction, { ok: false });
  return (
    <form action={action} className="grid gap-4">
      <ArrowSubmit pending={pending} pendingText="Taranıyor… (birkaç dakika sürebilir)" className="w-fit">Şimdi ilan tara</ArrowSubmit>
      <div aria-live="polite" className="grid gap-3">
        {state.error && <p className="border-l-2 border-bad pl-3 text-sm text-bad"><span className="font-semibold">Hata: </span>{state.error}</p>}
        {state.summary && <SummaryTable summary={state.summary} />}
      </div>
    </form>
  );
}
