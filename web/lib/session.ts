import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export async function requireSession() {
  const s = await getSession();
  if (!s) redirect("/giris");
  return s;
}

export async function requireAdmin() {
  const s = await requireSession();
  if ((s.user as { role?: string }).role !== "admin") redirect("/ilanlar");
  return s;
}

export function isAdmin(s: { user: object } | null | undefined) {
  return !!s && (s.user as { role?: string }).role === "admin";
}
