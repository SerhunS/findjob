// İlan analizi AI değerlendirmesi (elle; ağ gerekir): etiketli örneklerde (lib/ai/skills/job-analysis/fixtures.ts) hem kural yedeği hem model çıktısı için beklenen şart bulma oranı.
// Kullanım: AI_BASE_URL=... AI_API_KEY=... AI_MODEL=... npm run analysis:eval
import { FIXTURES, checkWants } from "../lib/ai/skills/job-analysis/fixtures";
import { aiAvailable } from "../lib/ai";
import { analyseJob } from "../lib/ai/skills/job-analysis";
import { rulesAnalysis } from "../lib/job-analysis";

async function main() {
  if (!aiAvailable()) {
    console.error("AI_BASE_URL yok: değerlendirme yapılamaz.");
    process.exit(1);
  }
  let want = 0;
  let rulesHit = 0;
  let aiHit = 0;
  let aiOk = 0;
  for (const f of FIXTURES) {
    const input = { title: f.title, description: f.description, source: f.source };
    const wants = [...f.expect, ...(f.aiExpect ?? [])];
    const rules = checkWants(rulesAnalysis(input), wants);
    const r = await analyseJob(input);
    const ai = r.output ? checkWants(r.output, wants) : { hit: [], miss: wants };
    want += wants.length;
    rulesHit += rules.hit.length;
    aiHit += ai.hit.length;
    if (r.source === "ai") aiOk++;
    console.log(`${f.id.padEnd(20)} kaynak=${r.source.padEnd(8)} kural ${rules.hit.length}/${wants.length}  yz ${ai.hit.length}/${wants.length}  ${r.ms} ms${ai.miss.length ? `  eksik: ${ai.miss.map((m) => `${m.kind}:${m.has}`).join(", ")}` : ""}`);
  }
  console.log(`\nÖzet: ${aiOk}/${FIXTURES.length} ilan doğrulamadan geçti (kalanı kural yedeği). Beklenen şartlar: kural ${rulesHit}/${want}, yz ${aiHit}/${want}.`);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
