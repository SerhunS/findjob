import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runLocked } from "@/collect/run";

export const runtime = "nodejs";
export const maxDuration = 300; // Vercel Hobby üst sınırı
export const dynamic = "force-dynamic";

function authorized(header: string | null, secret: string) {
  const a = Buffer.from(header ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Vercel Cron, CRON_SECRET tanımlıysa `Authorization: Bearer <CRON_SECRET>` gönderir.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET tanımlı değil" }, { status: 500 });
  if (!authorized(req.headers.get("authorization"), secret)) return NextResponse.json({ error: "yetkisiz" }, { status: 401 });
  const summary = await runLocked("cron", { deadlineMs: 270_000 });
  return NextResponse.json(summary ?? { error: "Tarama zaten sürüyor" }, { status: summary ? 200 : 409 });
}
