// Tek yapay zekâ istemcisi: OpenAI uyumlu chat-completions (OmniRoute, Groq, Cloudflare…). AI_BASE_URL yoksa kapalı.
// Çağıran her zaman null'a hazır olmalı (ağ, HTTP, JSON, zaman aşımı) ve kurallara düşmeli.
export const AI_TIMEOUT_MS = 15_000;

export const aiAvailable = () => !!process.env.AI_BASE_URL;

export function parseJson(s: string): unknown {
  const t = s.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try {
    return JSON.parse(t);
  } catch {
    const m = /\{[\s\S]*\}/.exec(t);
    try {
      return m ? JSON.parse(m[0]) : null;
    } catch {
      return null;
    }
  }
}

type ChatOpts = { system: string; user: string; json?: boolean; temperature?: number; timeoutMs?: number; fetchImpl?: typeof fetch };

/** Modelin yanıt metnini döndürür; json=true ise ayrıştırılmış nesneyi. Hata olursa null. */
export async function aiChat(o: ChatOpts): Promise<unknown | null> {
  const base = process.env.AI_BASE_URL?.replace(/\/+$/, "");
  if (!base) return null;
  try {
    const res = await (o.fetchImpl ?? fetch)(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(process.env.AI_API_KEY ? { authorization: `Bearer ${process.env.AI_API_KEY}` } : {}) },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "auto",
        temperature: o.temperature ?? 0,
        ...(o.json ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: o.system },
          { role: "user", content: o.user },
        ],
      }),
      signal: AbortSignal.timeout(o.timeoutMs ?? AI_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = j.choices?.[0]?.message?.content;
    if (!o.json) return typeof content === "string" ? content : null;
    return typeof content === "string" ? parseJson(content) : (content ?? null);
  } catch {
    return null;
  }
}
