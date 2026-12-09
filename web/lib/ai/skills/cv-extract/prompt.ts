// cv-extract istemi. Değişirse index.ts'deki VERSION artırılır ve testler/eval çalıştırılır.
import { FACT_KIND_LIST, FACT_SPECS } from "../../../facts";

export const PROMPT = `Aşağıdaki özgeçmiş metnini JSON'a çevir. SADECE metinde yazan bilgileri kullan; hiçbir şey uydurma, çıkarım yapma.
Yanıt biçimi: {"items":[{"kind":"...","data":{...}}]}
kind değerleri ve data alanları:
${FACT_KIND_LIST.map((k) => `- ${k.kind}: ${FACT_SPECS[k.kind].map((s) => `${s.key}${s.type === "month" ? " (YYYY-AA)" : s.type === "lines" || s.type === "list" ? " (string dizisi)" : ""}`).join(", ")}`).join("\n")}
Deneyim/eğitim bitiş tarihi sürüyorsa end boş string olsun. Metindeki değerleri aynen kopyala. Yalnız JSON döndür.`;
