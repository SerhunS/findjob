// İlandan beceri çıkarımı (saf): bölüme göre gerekli/tercih ayrımı ve teknoloji/kavram ayrımı.
//  - nitelikler -> gerekli; tercih -> tercih; başlıksız ilan metni -> gerekli
//  - görevler / tanınmayan bölüm -> yalnız somut teknoloji (dil, çatı, araç, platform), tercih sayılır; genel kavram sayılmaz
//  - hakkımızda / yan haklar / hukuki -> yok sayılır
//  - kavram (Code Review, Cybersecurity, Machine Learning ...) yalnız nitelik/tercih cümlesinde ve cümle bir istekse sayılır (ilgi/heves ve eğitim bölümü cümleleri istek değildir)
import { findSkills, isConcept, skillName } from "./skills";
import type { Segment } from "./score-parse";
import { norm } from "./seniority";

// Nitelik/tercih cümlesindeki kavram, cümle bir istek değilse sayılmaz: ilgi/hevesi anlatan ("AI enthusiast ... interested in learning")
// ya da eğitim bölümünü söyleyen ("... mühendisliği bölümünden mezun") cümle beceri istemez. shortcut: sözcük listesi.
const NOT_AN_ASK = /\b(interested in|enthusias\w*|curious|curiosity|passion\w*|excited|eager|merakli|ilgi duyan|tutkulu|mezun\w*|bolum\w*|fakulte\w*|degree|bachelor\w*|master's|masters? degree|msc|universite\w*|lisans\w*|diploma)\b/;

/** Bu cümlede kavramlar açık bir istek olarak sayılır mı. */
export function explicitAsk(sentence: string): boolean {
  return !NOT_AN_ASK.test(norm(sentence));
}

export type AdSkills = { required: number[]; preferred: number[] };

// shortcut: ilan kaynağı "ats:firma" ise firmanın kendi adı ("Datadog values...") beceri sayılmaz; başka kaynakta firma adı bilinmez.
const selfOf = (source?: string | null): string => norm((source ?? "").split(":")[1] ?? "").replace(/[^a-z0-9]/g, "");

/** Bölümlenmiş ilan cümleleri + başlıktan beceri kimlikleri. Başlıktaki her beceri (kavram dahil) gereklidir. */
export function extractSkills(title: string, segs: Segment[], source?: string | null): AdSkills {
  const self = selfOf(source);
  const own = (id: number) => self.length >= 4 && norm(skillName(id)).replace(/[^a-z0-9]/g, "") === self;
  const req = new Set<number>(findSkills(title));
  const pref = new Set<number>();
  for (const s of segs) {
    if (s.section === "about" || s.section === "benefits" || s.section === "legal") continue;
    const asks = s.section === "requirements" || s.section === "preferred" || s.section === "body";
    const target = s.section === "requirements" || s.section === "body" ? req : pref;
    const ask = asks && explicitAsk(s.text);
    for (const id of findSkills(s.text)) if (!own(id) && (!isConcept(id) || ask)) target.add(id);
  }
  for (const id of req) pref.delete(id);
  return { required: [...req], preferred: [...pref] };
}
