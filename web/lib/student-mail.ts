// Doğrulama kodu e-postası: Resend REST (bağımlılık yok). Anahtar yoksa gönderilmez.
export type MailResult = "sent" | "no-config" | "failed";

export async function sendStudentCode(to: string, code: string): Promise<MailResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV !== "production") console.log(`[öğrenci doğrulama] ${to} kodu: ${code}`);
    return "no-config";
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || "FindJob <onboarding@resend.dev>",
        to: [to],
        subject: "FindJob öğrenci doğrulama kodu",
        text: `Öğrenci doğrulama kodun: ${code}\n\nKod 15 dk geçerlidir. Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin.`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
