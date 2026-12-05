import { loadEnv } from "./env";
loadEnv();

// Kullanım: npm run reset:link -- ornek@eposta.com
async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error("Kullanım: npm run reset:link -- ornek@eposta.com");
    process.exit(1);
  }
  const { createResetLink, RESET_HOURS } = await import("../lib/reset-link");
  const { closeDb } = await import("../db");
  const url = await createResetLink(email, process.env.BETTER_AUTH_URL ?? "http://localhost:3000");
  await closeDb();
  if (!url) {
    console.error("Bu e-postayla kullanıcı yok.");
    process.exit(1);
  }
  console.log(`Şifre yenileme linki (${RESET_HOURS} saat geçerli, tek kullanımlık):\n${url}`);
}
main();
