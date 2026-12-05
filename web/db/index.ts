import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Db = PostgresJsDatabase<typeof schema>;
type G = typeof globalThis & { __fjSql?: ReturnType<typeof postgres>; __fjDb?: Db };
const g = globalThis as G;

function getDb(): Db {
  if (!g.__fjDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL tanımlı değil");
    // prepare:false → Neon havuzlayıcısı (pgbouncer) ile de çalışır. Sunucusuz ortamda az bağlantı.
    g.__fjSql = postgres(url, { max: 3, idle_timeout: 20, connect_timeout: 15, prepare: false });
    g.__fjDb = drizzle(g.__fjSql, { schema });
  }
  return g.__fjDb;
}

// Bağlantı ilk sorguda kurulur; böylece DATABASE_URL olmadan `next build` de çalışır.
export const db = new Proxy({} as Db, {
  get: (_t, prop) => Reflect.get(getDb(), prop),
});

export async function closeDb() {
  await g.__fjSql?.end();
  g.__fjSql = undefined;
  g.__fjDb = undefined;
}

export { schema };
