"use server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export type ResetState = { error: string } | null;

export async function sifreYenile(_prev: ResetState, fd: FormData): Promise<ResetState> {
  const token = String(fd.get("token") ?? "");
  const password = String(fd.get("password") ?? "");
  if (password.length < 10 || password.length > 128) return { error: "Şifre 10 ile 128 karakter arasında olmalı." };
  try {
    await auth.api.resetPassword({ body: { newPassword: password, token } });
  } catch {
    return { error: "Link geçersiz ya da süresi dolmuş. Yeni link iste." };
  }
  redirect("/giris?yenilendi=1");
}
