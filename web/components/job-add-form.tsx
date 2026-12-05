"use client";
import * as React from "react";
import { addJobAction, previewJobAction, type AddState, type PreviewState } from "@/app/(app)/ilanlar/ekle/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const err = (m?: string) => m && <p role="alert" className="border-l-2 border-bad pl-3 text-sm text-bad">{m}</p>;

export function JobAddForm() {
  const [prev, preview, checking] = React.useActionState<PreviewState, FormData>(previewJobAction, {});
  const [added, add, adding] = React.useActionState<AddState, FormData>(addJobAction, {});
  const d = prev.draft;
  return (
    <div className="grid gap-8">
      <form action={preview} className="grid gap-3">
        <label htmlFor="girdi" className="text-sm font-medium">İlan bağlantısı ve/veya ilan metni</label>
        <textarea id="girdi" name="girdi" rows={8} required className="w-full rounded-sm border border-control bg-surface px-3 py-2 text-base text-fg" placeholder={"LinkedIn ilan bağlantısını ya da ilanın metnini yapıştır.\nMetin yapıştırırsan ilk satır unvan, ikinci satır firma olarak okunur."} />
        {err(prev.error)}
        <Button type="submit" disabled={checking} className="w-fit">{checking ? "Okunuyor…" : "Önizle"}</Button>
      </form>
      {d && (
        <form action={add} key={`${d.url}|${d.title}`} className="grid gap-4 border border-line bg-surface p-4 sm:p-5" aria-label="İlan önizlemesi">
          <h2 className="text-lg font-semibold">Önizleme</h2>
          <p className="text-sm text-fg-muted">Gerekirse düzelt, sonra ekle.</p>
          {([["title", "Unvan", d.title], ["company", "Firma", d.company], ["location", "Yer", d.location], ["url", "İlan bağlantısı", d.url]] as const).map(([name, label, v]) => (
            <div key={name} className="grid gap-1.5">
              <label htmlFor={`e-${name}`} className="text-sm">{label}</label>
              <Input id={`e-${name}`} name={name} defaultValue={v} maxLength={name === "url" ? 2000 : 200} />
            </div>
          ))}
          <div className="grid gap-1.5">
            <label htmlFor="e-description" className="text-sm">Açıklama</label>
            <textarea id="e-description" name="description" rows={8} defaultValue={d.description} className="w-full rounded-sm border border-control bg-surface px-3 py-2 text-sm text-fg" />
          </div>
          {err(added.error)}
          <Button type="submit" disabled={adding} className="w-fit">{adding ? "Ekleniyor…" : "Ekle"}</Button>
        </form>
      )}
    </div>
  );
}
