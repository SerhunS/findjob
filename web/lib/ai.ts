// Tek yapay zekâ istemcisi: OpenAI uyumlu chat-completions. Sıra: AI_BASE_URL (Groq), sonra Cloudflare Workers AI (CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_AI_TOKEN). İkisi de yoksa kapalı.
// Çağıran her zaman null'a hazır olmalı (ağ, HTTP, JSON, zaman aşımı) ve kurallara düşmeli.
export const AI_TIMEOUT_MS = 15_000;

type Provider = { name: string; url: string; key?: string; model: string; jsonMode: boolean };

/** Sağlayıcı sırası: önce AI_BASE_URL (Groq), sonra Cloudflare Workers AI (ücretsiz katman; girdiyi eğitimde kullanmaz). */
export function aiProviders(env: Record<string, string | undefined> = process.env): Provider[] {
  const out: Provider[] = [];
  const base = env.AI_BASE_URL?.replace(/\/+$/, "");
  if (base) out.push({ name: "primary", url: `${base}/chat/completions`, key: env.AI_API_KEY, model: env.AI_MODEL || "auto", jsonMode: true });
  const cfAcc = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const cfKey = env.CLOUDFLARE_AI_TOKEN?.trim();
  if (cfAcc && cfKey)
    out.push({
      name: "cloudflare",
      url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAcc)}/ai/v1/chat/completions`,
      key: cfKey,
      model: env.CLOUDFLARE_AI_MODEL || "@cf/openai/gpt-oss-120b",
      jsonMode: false, // shortcut: json_object desteği modele göre değişir; parseJson metinden JSON'u zaten ayıklar.
    });
  return out;
}

export const aiAvailable = () => aiProviders().length > 0;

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

// Sonraki sağlayıcıya geçilen durumlar: kota/dakika sınırı (429), sunucu hatası, ağ hatası, zaman aşımı.
// 200 gelip içerik bozuksa geçilmez: çağıran doğrulamada eler ve kurala düşer.
const retryable = (status: number) => status === 429 || status >= 500;

/** Modelin yanıt metnini döndürür; json=true ise ayrıştırılmış nesneyi. Hiçbir sağlayıcı yanıt vermezse null. */
export async function aiChat(o: ChatOpts): Promise<unknown | null> {
  for (const p of aiProviders()) {
    try {
      const res = await (o.fetchImpl ?? fetch)(p.url, {
        method: "POST",
        headers: { "content-type": "application/json", ...(p.key ? { authorization: `Bearer ${p.key}` } : {}) },
        body: JSON.stringify({
          model: p.model,
          temperature: o.temperature ?? 0,
          ...(o.json && p.jsonMode ? { response_format: { type: "json_object" } } : {}),
          messages: [
            { role: "system", content: o.system },
            { role: "user", content: o.user },
          ],
        }),
        signal: AbortSignal.timeout(o.timeoutMs ?? AI_TIMEOUT_MS),
      });
      if (!res.ok) {
        if (retryable(res.status)) continue;
        return null;
      }
      const j = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
      const content = j.choices?.[0]?.message?.content;
      if (!o.json) return typeof content === "string" ? content : null;
      return typeof content === "string" ? parseJson(content) : (content ?? null);
    } catch {
      continue;
    }
  }
  return null;
}
