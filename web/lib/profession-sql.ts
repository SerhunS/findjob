// SQL karşılığı: lib/taxonomy expandFields (profil satırının "Tüm alanlar"ı mesleğin somut alanlarına açılır). Ham SQL kullanan toplu işler için.
import { sql } from "drizzle-orm";
import { PROFESSIONS } from "./taxonomy";

const arr = (ids: readonly string[]) => sql`array[${sql.join(ids.map((f) => sql`${f}`), sql`, `)}]::text[]`;

/** `alias` = profile tablosunun takma adı; sonuç text[] (somut alan kimlikleri). */
export const expandedFieldsSql = (alias = "p") => {
  const col = (c: string) => sql.raw(`${alias}.${c}`);
  const byProfession = sql.join(PROFESSIONS.map((pr) => sql`when ${pr.id} then ${arr(pr.fields)}`), sql` `);
  return sql`(case when 'all_engineering' = any(${col("fields")}) then (case ${col("profession")} ${byProfession} else ${arr(PROFESSIONS[0].fields)} end) else ${col("fields")} end)`;
};
