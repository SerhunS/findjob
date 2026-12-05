"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { createFirstAdmin, setupOpen } from "@/lib/setup";

export type KurulumState = { error: string } | null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function kurulumYap(_prev: KurulumState, fd: FormData): Promise<KurulumState> {
  // Token ve "0 kullanıcı" koşulu burada yeniden denetlenir; form alanına güvenilmez.
  if (!(await setupOpen(String(fd.get("token") ?? "")))) return { error: "Kurulum kapalı." };
  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (name.length < 2 || name.length > 80) return { error: "Ad en az 2, en fazla 80 karakter olmalı." };
  if (!EMAIL_RE.test(email)) return { error: "E-posta adresi geçerli görünmüyor." };
  if (password.length < 10 || password.length > 128) return { error: "Şifre 10 ile 128 karakter arasında olmalı." };

  if ((await createFirstAdmin({ name, email, password })) !== "ok") return { error: "Kurulum kapalı." };
  await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  redirect("/admin/davetler");
}
