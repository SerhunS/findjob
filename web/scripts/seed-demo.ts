// Yerel geliştirme: ~20 sentetik ilan + firma ekler. Yalnızca yerel veritabanına izin verir.
//   DATABASE_URL=postgres://postgres@127.0.0.1:54329/findjob_dev npm run seed:demo
import postgres from "postgres";
import { seedDemo } from "../e2e/seed";

const url = process.env.DATABASE_URL;
if (!url || !/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error("seed:demo yalnızca yerel veritabanında çalışır (DATABASE_URL 127.0.0.1/localhost olmalı).");
  process.exit(1);
}
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
seedDemo(sql)
  .then(() => console.log("Örnek veri eklendi."))
  .finally(() => sql.end());
