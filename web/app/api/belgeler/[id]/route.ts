import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { document } from "@/db/schema";
import { getSession } from "@/lib/session";

/** Belge indirme: yalnızca sahibi; başkasının belgesi 404 (varlığı sızdırılmaz). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return new Response("Oturum yok", { status: 401 });
  const { id } = await params;
  const [d] = await db.select().from(document).where(and(eq(document.id, id), eq(document.userId, s.user.id)));
  if (!d) return new Response("Bulunamadı", { status: 404 });
  const data = d.bytes ?? Buffer.from(d.body ?? "", "utf-8");
  const ascii = d.filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": d.mime,
      "content-disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(d.filename)}`,
      "content-length": String(data.length),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
