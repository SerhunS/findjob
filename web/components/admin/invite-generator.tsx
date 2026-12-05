"use client";
import { MAX_USERS } from "@/lib/constants";
import { Check, Copy, Lock } from "lucide-react";
import * as React from "react";
import { ArrowSubmit } from "@/components/arrow-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createInviteAction, type CreateState } from "@/app/(app)/admin/davetler/actions";
import { copyText } from "./copy";

export function InviteGenerator({ full }: { full: boolean }) {
  const [state, action, pending] = React.useActionState<CreateState, FormData>(createInviteAction, { ok: false });
  const [copied, setCopied] = React.useState(false);
  const formRef = React.useRef<HTMLFormElement>(null);
  const link = state.ok && state.code ? `${typeof window === "undefined" ? "" : window.location.origin}/davet/${state.code}` : null;

  React.useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.nonce, state.ok]);

  return (
    <section aria-labelledby="uret" className="grid gap-4 border border-line bg-surface p-4 sm:p-5">
      <h2 id="uret" className="text-lg font-semibold">Davet linki üret</h2>
      <form ref={formRef} action={action} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="note">Not (isteğe bağlı)</Label>
          <Input id="note" name="note" maxLength={120} autoComplete="off" placeholder="Örn. Ayşe için…" disabled={full} />
        </div>
        <p className="text-sm text-fg-muted">Link tek kullanımlıktır ve 7 gün geçerlidir.</p>
        {full ? (
          <p role="status" className="flex items-center gap-2 text-sm text-warn">
            <Lock className="size-4" aria-hidden="true" />
            {MAX_USERS} kullanıcı sınırına ulaşıldı. Yeni davet üretilemez.
          </p>
        ) : (
          <ArrowSubmit pending={pending} pendingText="Üretiliyor…" className="w-fit">Davet linki üret</ArrowSubmit>
        )}
        <div aria-live="polite">
          {state.error && !state.ok && <p className="border-l-2 border-bad pl-3 text-sm text-bad"><span className="font-semibold">Hata: </span>{state.error}</p>}
        </div>
      </form>
      {link && (
        <div className="grid gap-2 border-t border-line pt-4" data-testid="yeni-davet">
          <Label htmlFor="yeni-link">Yeni davet linki</Label>
          <div className="flex gap-2">
            <Input id="yeni-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} spellCheck={false} className="font-mono text-sm" />
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                if (await copyText(link)) {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }
              }}
            >
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? "Kopyalandı" : "Kopyala"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
