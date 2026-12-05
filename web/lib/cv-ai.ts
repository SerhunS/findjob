// Seçmeli yapay zekâ ayıklama: OpenAI uyumlu tek bir chat-completions uç noktası (OmniRoute, Groq, Cloudflare…).
// Çıktı güvenilmez sayılır: şemaya göre doğrulanır, kaynak metinde geçmeyen öğeler atılır. Hata/zaman aşımında null döner (kurallara düşülür).
import { FACT_KIND_LIST, FACT_SPECS, factToForm, isFactKind, parseFact, type FactData } from "./facts";
import { fold, mk, type Draft } from "./cv-extract";

export const AI_TIMEOUT_MS = 15_000;
const AI_INPUT_MAX = 12_000;
const MAX_ITEMS = 60;

export const aiAvailable = () => !!process.env.AI_BASE_URL;

const norm = (s: string) => fold(s).replace(/\s+/g, " ").trim();
const wordsOf = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3);

/** Model çıktısını (ham JSON) doğrular; kaynak metinde geçmeyen her şeyi eler. */
export function validateAiOutput(raw: unknown, source: string): Draft[] {
  const src = norm(source);
  const srcWords = new Set(wordsOf(source));
  const items = raw && typeof raw === "object" ? (raw as { items?: unknown }).items : null;
  if (!Array.isArray(items)) return [];
  const out: Draft[] = [];
  for (const it of items.slice(0, MAX_ITEMS)) {
    const kind = (it as { kind?: unknown })?.kind;
    const d = (it as { data?: unknown })?.data;
    if (!isFactKind(kind) || !d || typeof d !== "object") continue;
    const part: Record<string, string | string[]> = {};
    let ok = true;
    for (const s of FACT_SPECS[kind]) {
      const v = (d as Record<string, unknown>)[s.key];
      const strs = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? [v] : [];
      const vals = strs.map((x) => x.trim()).filter(Boolean);
      if (s.type === "month" || s.type === "url") {
        // Ay serbest (metinde "Haz 2024" geçer, ISO geçmez); URL kaynakta geçmeli.
        const x = vals[0] ?? "";
        part[s.key] = s.type === "url" && x && !src.includes(norm(x).replace(/^https?:\/\//, "").replace(/\/$/, "")) ? "" : x;
      } else if (s.type === "text") {
        const x = vals[0] ?? "";
        if (x && !src.includes(norm(x))) ok = false; // anahtar metin kaynakta yok: uydurma
        part[s.key] = x;
      } else if (s.type === "list") {
        part[s.key] = vals.filter((x) => src.includes(norm(x))); // kaynakta olmayan beceriyi at
      } else {
        // textarea / lines: yeniden yazılmış olabilir; sözcüklerin çoğu kaynakta geçmeli.
        const joined = vals.join(" ");
        const w = wordsOf(joined);
        if (w.length && w.filter((x) => srcWords.has(x)).length / w.length < 0.7) ok = false;
        part[s.key] = s.type === "lines" ? vals : joined;
      }
    }
    if (!ok) continue;
    const draft = mk(kind, part);
    // Biçim doğrulaması: geçersiz ay yazımlarını boşalt, sonra şemadan geçir.
    const form = factToForm(kind, draft.data);
    for (const s of FACT_SPECS[kind]) if (s.type === "month" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(form[s.key])) form[s.key] = "";
    const p = parseFact(kind, form);
    if ("error" in p) {
      // Zorunlu alan eksikse öğe atılır; isteğe bağlı hata (uzunluk vb.) için de atılır.
      continue;
    }
    out.push({ kind, data: p.data as FactData });
  }
  return out;
}

const PROMPT = `Aşağıdaki özgeçmiş metnini JSON'a çevir. SADECE metinde yazan bilgileri kullan; hiçbir şey uydurma, çıkarım yapma.
Yanıt biçimi: {"items":[{"kind":"...","data":{...}}]}
kind değerleri ve data alanları:
${FACT_KIND_LIST.map((k) => `- ${k.kind}: ${FACT_SPECS[k.kind].map((s) => `${s.key}${s.type === "month" ? " (YYYY-AA)" : s.type === "lines" || s.type === "list" ? " (string dizisi)" : ""}`).join(", ")}`).join("\n")}
Deneyim/eğitim bitiş tarihi sürüyorsa end boş string olsun. Metindeki değerleri aynen kopyala. Yalnız JSON döndür.`;

function parseJson(s: string): unknown {
  const t = s.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try {
    return JSON.parse(t);
  } catch {
    const m = /\{[\s\S]*\}/.exec(t);
    return m ? JSON.parse(m[0]) : null;
  }
}

/** Başarısız olursa (ağ, HTTP, JSON, zaman aşımı, boş sonuç) null: çağıran kurallara düşer. */
export async function extractWithAi(text: string, fetchImpl: typeof fetch = fetch): Promise<Draft[] | null> {
  const base = process.env.AI_BASE_URL?.replace(/\/+$/, "");
  if (!base) return null;
  try {
    const res = await fetchImpl(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(process.env.AI_API_KEY ? { authorization: `Bearer ${process.env.AI_API_KEY}` } : {}) },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "auto",
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: PROMPT },
          { role: "user", content: text.slice(0, AI_INPUT_MAX) },
        ],
      }),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = j.choices?.[0]?.message?.content;
    const parsed = typeof content === "string" ? parseJson(content) : content;
    const drafts = validateAiOutput(parsed, text);
    return drafts.length ? drafts : null;
  } catch {
    return null;
  }
}
