---
name: findjob-ai
description: FindJob'da yapay zekâ özelliği eklerken veya değiştirirken kullan (yeni AI işi, istem değişikliği, doğrulama/fallback). docs/AI-SKILLS.md standardını uygular.
---

# FindJob yapay zekâ özelliği

1. `docs/AI-SKILLS.md` ve `web/lib/ai/skill.ts` oku; örnek: `web/lib/ai/skills/cv-extract/`.
2. Yeni iş = yeni skill: `web/lib/ai/skills/<ad>/` (index.ts `Skill` tanımı, prompt.ts, README.md, test). Çağrı yalnız `runSkill` ile; doğrudan `aiChat` çağırma.
3. Çıktı hep `parse` + `validate`'ten geçer; kaynakta olmayan şey atılır (CV'ye uydurma yok). Fallback zorunlu.
4. İstem/şema değişince `version` artır, skill testlerini çalıştır.
5. Kota (`lib/ai-quota.ts`) çağıranda: kullanıcı eylemi başına 1 AI işlemi.
6. Testlerde `chat` enjekte et ya da `fixture` kullan; ağa çıkma. Arayüz metni Türkçe.
7. Bitirince `npm run typecheck && npm run lint && npm run test:unit`; docs/AI-SKILLS.md listesini güncelle.
