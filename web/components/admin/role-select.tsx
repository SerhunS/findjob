"use client";
import * as React from "react";
import { toast } from "sonner";
import { setRoleAction } from "@/app/(app)/admin/kullanicilar/actions";

type Role = "admin" | "member";

export function RoleSelect({ id, label, role, disabled }: { id: string; label: string; role: Role; disabled: boolean }) {
  const [value, setValue] = React.useState<Role>(role);
  const [busy, setBusy] = React.useState(false);
  return (
    <select
      aria-label={`${label} rolü`}
      value={value}
      disabled={disabled || busy}
      title={disabled ? "Kendi rolünü değiştiremezsin" : undefined}
      className="h-8 rounded-md border border-line bg-surface px-2 text-sm text-fg disabled:opacity-60"
      onChange={async (e) => {
        const next = e.currentTarget.value as Role;
        if (next === "admin" && !confirm(`${label} admin yapılsın mı? Admin tüm kullanıcıları ve verileri yönetebilir.`)) return;
        setBusy(true);
        const r = await setRoleAction(id, next);
        setBusy(false);
        if (r.ok) setValue(next);
        toast(r.ok ? `Rol güncellendi: ${next === "admin" ? "Admin" : "Kullanıcı"}` : (r.error ?? "Rol değiştirilemedi"));
      }}
    >
      <option value="member">Kullanıcı</option>
      <option value="admin">Admin</option>
    </select>
  );
}
