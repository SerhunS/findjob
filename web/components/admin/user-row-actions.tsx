"use client";
import { KeyRound } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { deleteUserAction, resetLinkAction } from "@/app/(app)/admin/kullanicilar/actions";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copyText } from "./copy";

export function UserRowActions({ id, label, canDelete }: { id: string; label: string; canDelete: boolean }) {
  const [busy, setBusy] = React.useState(false);
  const [url, setUrl] = React.useState<string | null>(null);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await resetLinkAction(id);
            setBusy(false);
            if (!r.ok || !r.url) return void toast(r.error ?? "Link üretilemedi");
            setUrl(r.url);
            toast((await copyText(r.url)) ? "Şifre yenileme linki kopyalandı" : "Linki elle kopyala");
          }}
        >
          <KeyRound aria-hidden="true" />
          Şifre yenileme linki<span className="sr-only"> ({label})</span>
        </Button>
        {canDelete ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" size="sm" variant="destructive">Sil<span className="sr-only"> ({label})</span></Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogTitle>{label} silinsin mi?</AlertDialogTitle>
              <AlertDialogDescription>Hesabı, profili, gerçekleri, CV&apos;leri ve başvuru takibi silinir. Firma oyları anonim olarak kalır. Bu işlem geri alınamaz.</AlertDialogDescription>
              <AlertDialogFooter>
                <AlertDialogCancel>Vazgeç</AlertDialogCancel>
                <AlertDialogAction
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const r = await deleteUserAction(id);
                    setBusy(false);
                    toast(r.ok ? "Kullanıcı silindi" : (r.error ?? "Silinemedi"));
                  }}
                >
                  {busy ? "Siliniyor…" : "Kullanıcıyı sil"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>
      {url ? (
        <div className="grid gap-1">
          <label htmlFor={`reset-${id}`} className="text-xs text-fg-muted">24 saat geçerli, tek kullanımlık. Kullanıcıya ilet:</label>
          <Input id={`reset-${id}`} readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="h-9 text-xs" />
        </div>
      ) : null}
    </div>
  );
}
