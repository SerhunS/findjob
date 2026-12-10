// Yapay zekâ "skill" standardı (docs/AI-SKILLS.md): her AI işi tek tip tanım + tek çalıştırıcı.
// Kural: model çıktısı güvenilmez; parse (şema) + validate (kaynağa dayalılık) geçmeden hiçbir şey kullanıcıya/CV'ye gitmez; her hata kural tabanlı fallback'e düşer.
// Kota (lib/ai-quota.ts) çağıranın işidir: bir kullanıcı eylemi = 1 AI işlemi, içeride birkaç çağrı olsa da. runSkill kotaya dokunmaz.
import { createHash } from "node:crypto";
import { aiAvailable, aiChat } from "../ai";
import { maskPii, unmaskPii } from "./pii";

export type SkillSettings = { temperature: number; json: boolean; timeoutMs: number; maxInputChars: number };

export type Skill<I, O> = {
  name: string;
  /** Prompt veya şema değişince artırılır; önbellek anahtarına girer. */
  version: number;
  purpose: string;
  settings: SkillSettings;
  buildPrompt(input: I, settings: SkillSettings): { system: string; user: string };
  /** Ham model çıktısı → şemaya uyan çıktı; uymuyorsa null. */
  parse(raw: unknown): O | null;
  /** Uydurma/kaynak dışı her şeyi eler; kullanılabilir bir şey kalmadıysa null. */
  validate(output: O, input: I): O | null;
  /** Kural tabanlı yedek (AI kapalı/başarısız). null = yedek de yok, çağıran kendi yoluna düşer. */
  fallback(input: I): O | null;
  /** Kişisel veri içeren girdi: e-posta/telefon/TCKN/profil adresi modele gitmeden gizlenir, çıktıda geri açılır (lib/ai/pii.ts). */
  maskPii?: boolean;
  /** AI_FIXTURES=1 (yalnız testte): ağsız sabit çıktı. */
  fixture?(input: I): O | null;
};

export type SkillSource = "ai" | "fallback" | "fixture";
export type SkillResult<O> = { output: O | null; source: SkillSource; ms: number; cached?: boolean };

export type SkillCache = {
  get(key: string): Promise<unknown | undefined> | unknown | undefined;
  set(key: string, value: unknown): Promise<void> | void;
};
export type SkillChat = (o: { system: string; user: string; json?: boolean; temperature?: number; timeoutMs?: number; fetchImpl?: typeof fetch }) => Promise<unknown | null>;
export type RunOpts = { chat?: SkillChat; fetchImpl?: typeof fetch; cache?: SkillCache; available?: boolean; fixtures?: boolean };

/** shortcut: süreç içi bellek önbelleği (sınırsız büyür, süreç ömrü kadar); kalıcı sürümü DB tabanlı SkillCache olarak eklenecek. */
export function memoryCache(): SkillCache {
  const m = new Map<string, unknown>();
  return { get: (k) => m.get(k), set: (k, v) => void m.set(k, v) };
}

export const cacheKey = (name: string, version: number, input: unknown) =>
  createHash("sha256").update(`${name}\0${version}\0${JSON.stringify(input)}`).digest("hex");

/** Sırayla: fixture → önbellek → erişilebilirlik → aiChat → parse → validate. Herhangi bir hata/null fallback'e düşer; asla fırlatmaz. */
export async function runSkill<I, O>(skill: Skill<I, O>, input: I, o: RunOpts = {}): Promise<SkillResult<O>> {
  const t0 = Date.now();
  const done = (output: O | null, source: SkillSource, cached?: boolean): SkillResult<O> => ({ output, source, ms: Date.now() - t0, ...(cached ? { cached } : {}) });
  const fallback = () => done(skill.fallback(input), "fallback");
  try {
    if ((o.fixtures ?? process.env.AI_FIXTURES === "1") && skill.fixture) {
      const f = skill.fixture(input);
      return f == null ? fallback() : done(f, "fixture");
    }
    const key = o.cache ? cacheKey(skill.name, skill.version, input) : "";
    if (o.cache) {
      const hit = await o.cache.get(key);
      if (hit != null) return done(hit as O, "ai", true);
    }
    if (!(o.available ?? (!!o.chat || aiAvailable()))) return fallback();
    const { system, user } = skill.buildPrompt(input, skill.settings);
    if (user.length > skill.settings.maxInputChars) return fallback();
    const { temperature, json, timeoutMs } = skill.settings;
    const m = skill.maskPii ? maskPii(user) : null;
    const reply = await (o.chat ?? aiChat)({ system, user: m ? m.text : user, json, temperature, timeoutMs, fetchImpl: o.fetchImpl });
    const raw = m ? unmaskPii(reply, m.map) : reply;
    if (raw == null) return fallback();
    const parsed = skill.parse(raw);
    const valid = parsed == null ? null : skill.validate(parsed, input);
    if (valid == null) return fallback();
    if (o.cache) await o.cache.set(key, valid);
    return done(valid, "ai");
  } catch {
    return fallback();
  }
}
