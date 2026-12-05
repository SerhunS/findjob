"use client";
import * as React from "react";
import { ArrowSubmit } from "@/components/arrow-button";
import { fillDescriptionsAction, type FillState } from "@/app/(app)/admin/tarama/actions";

export function FillDescriptions() {
  const [state, action, pending] = React.useActionState<FillState>(fillDescriptionsAction, { ok: false });
  return (
    <form action={action} className="grid gap-4">
      <ArrowSubmit pending={pending} pendingText="Tamamlanıyor… (en fazla ~4 dakika)" className="w-fit">Açıklamaları tamamla</ArrowSubmit>
      <div aria-live="polite">
        {state.error && <p className="border-l-2 border-bad pl-3 text-sm text-bad"><span className="font-semibold">Hata: </span>{state.error}</p>}
        {state.ok && <p className="text-sm" data-testid="tamamla-sonuc">{state.filled} açıklama alındı, {state.remaining} ilanın açıklaması hâlâ eksik.</p>}
      </div>
    </form>
  );
}
