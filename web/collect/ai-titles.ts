// Belirsiz unvanları ("Sales Engineer, Data") yapay zekâya sorar; yapay zekâ yoksa/başarısızsa kurallar karar verir (elenir).
import { aiAvailable, aiChat } from "../lib/ai";
import { classifyTitle } from "../lib/fields";
import type { RawJob } from "./normalize";
import { keepJob } from "./prepare";

export const AI_BATCH = 40;
type Chat = (o: { system: string; user: string; json: boolean }) => Promise<unknown | null>;

const SYSTEM =
  'Her unvan için ilanın bir yazılım/bilgi teknolojileri teknik rolü olup olmadığını söyle. Yalnızca JSON döndür: {"0":"tech","1":"non_tech",...}. Satış, pazarlama, İK, finans, hukuk, müşteri başarısı rolleri non_tech; yazılım/veri/altyapı/güvenlik mühendisliği tech.';

/** Dizideki sıraya karşılık gelen tech=true listesi. Yanıt eksik/bozuksa o unvan false (elenir). */
export async function aiTechTitles(titles: string[], chat: Chat = aiChat): Promise<boolean[]> {
  const out: boolean[] = titles.map(() => false);
  for (let i = 0; i < titles.length; i += AI_BATCH) {
    const part = titles.slice(i, i + AI_BATCH);
    const r = await chat({ system: SYSTEM, user: JSON.stringify(Object.fromEntries(part.map((t, k) => [String(k), t]))), json: true });
    if (!r || typeof r !== "object") continue;
    part.forEach((_, k) => {
      out[i + k] = (r as Record<string, unknown>)[String(k)] === "tech";
    });
  }
  return out;
}

/** keepJob'u geçmeyen ama belirsiz olan ilanlar yapay zekâ "tech" derse kalır; diğerleri keepJob'a göre. */
export async function dropNonTech<T extends RawJob>(jobs: T[], chat?: Chat, enabled = aiAvailable()): Promise<T[]> {
  const amb = jobs.filter((j) => !keepJob(j) && classifyTitle(j.title, j.description ?? "") === "ambiguous");
  const ok = new Set<T>();
  if (amb.length && enabled) {
    const res = await aiTechTitles(amb.map((j) => j.title), chat);
    amb.forEach((j, i) => res[i] && ok.add(j));
  }
  return jobs.filter((j) => keepJob(j) || ok.has(j));
}
