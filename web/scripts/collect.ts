// Gece ilan toplama (GitHub Actions / elle): asıl iş collect/run.ts içinde.
import { loadEnv } from "./env";
loadEnv();
import { runLocked } from "../collect/run";

const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);

runLocked("cli", { log })
  .then((s) => {
    if (!s) return log("Tarama zaten sürüyor, çıkıldı");
    // Tüm kaynaklar başarısızsa iş kırmızı olsun; kısmi hata yeşil kalır (log'da görünür).
    if (s.sources.length && s.sources.every((x) => x.errors)) process.exit(1);
  })
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
