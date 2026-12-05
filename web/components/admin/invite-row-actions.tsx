"use client";
import { Copy } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { revokeInviteAction } from "@/app/(app)/admin/davetler/actions";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { copyText } from "./copy";

export function InviteRowActions({ id, code, label }: { id: string; code: string; label: string }) {
  const [busy, setBusy] = React.useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={async () => {
          const ok = await copyText(`${window.location.origin}/davet/${code}`);
          toast(ok ? "Davet linki kopyalandı" : "Kopyalanamadı; linki elle seç.");
        }}
      >
        <Copy aria-hidden="true" />
        Kopyala<span className="sr-only"> ({label})</span>
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" size="sm" variant="destructive">İptal et<span className="sr-only"> ({label})</span></Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>Davet iptal edilsin mi?</AlertDialogTitle>
          <AlertDialogDescription>“{label}” için üretilen link artık çalışmaz. Bu işlem geri alınamaz.</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const r = await revokeInviteAction(id);
                setBusy(false);
                toast(r.ok ? "Davet iptal edildi" : (r.error ?? "İptal edilemedi"));
              }}
            >
              {busy ? "İptal ediliyor…" : "Daveti iptal et"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
