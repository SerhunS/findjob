"use client";
import * as React from "react";
import { addCompanyAction, type AddCompanyState } from "@/app/(app)/firmalar/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function CompanyAddForm() {
  const [state, add, pending] = React.useActionState<AddCompanyState, FormData>(addCompanyAction, {});
  return (
    <details className="border border-line bg-surface p-4" open={!!state.error}>
      <summary className="min-h-11 cursor-pointer text-sm font-medium leading-[2.75rem]">Firma ekle</summary>
      <form action={add} className="grid gap-3 pt-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="grid gap-1.5">
          <label htmlFor="firma-adi" className="text-sm">Firma adı</label>
          <Input id="firma-adi" name="name" defaultValue={state.name} required maxLength={150} autoComplete="organization" />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="firma-site" className="text-sm">Web sitesi</label>
          <Input id="firma-site" name="website" defaultValue={state.website} type="url" required maxLength={300} placeholder="https://firma.com" />
        </div>
        <Button type="submit" disabled={pending}>{pending ? "Ekleniyor…" : "Ekle"}</Button>
        {state.error && <p role="alert" className="border-l-2 border-bad pl-3 text-sm text-bad sm:col-span-3">{state.error}</p>}
        <p className="text-sm text-fg-muted sm:col-span-3">Eklediğin firma Hedef firman olur ve hemen doğrulanır.</p>
      </form>
    </details>
  );
}
