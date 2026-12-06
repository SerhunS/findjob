import { cvDocx, cvPdf, DOCX_MIME, PDF_MIME } from "@/lib/cv-render";
import { slug } from "@/lib/documents";
import { generalCv, getJobCv } from "@/lib/job-cv";
import { getSession } from "@/lib/session";

/** CV indirme (yalnızca kendi CV'n): ?f=pdf|docx; ?job=<ilan> verilirse o ilana özel CV, yoksa genel CV. Dosya istek anında üretilir, saklanmaz. */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return new Response("Oturum yok", { status: 401 });
  const q = new URL(req.url).searchParams;
  const f = q.get("f");
  if (f !== "pdf" && f !== "docx") return new Response("Geçersiz biçim", { status: 400 });
  const jobId = q.get("job");
  const cv = jobId ? await getJobCv(s.user.id, jobId) : ((await generalCv(s.user.id))?.cv ?? null);
  if (!cv) return new Response("CV bulunamadı", { status: 404 });
  const data = f === "pdf" ? await cvPdf(cv) : await cvDocx(cv);
  const filename = `cv-${slug(s.user.name)}${jobId ? "-ilana-ozel" : ""}.${f}`;
  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": f === "pdf" ? PDF_MIME : DOCX_MIME,
      "content-disposition": `attachment; filename="${filename}"`,
      "content-length": String(data.length),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
