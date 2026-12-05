import { redirect } from "next/navigation";
import { getProfile } from "@/lib/profile";
import { requireSession } from "@/lib/session";
import { resumePage } from "@/lib/steps";

// Kaldığın adımdan devam: kayıtlı adıma göre yönlendirir; bitenler profile gider.
export default async function BaslangicIndex() {
  const { user } = await requireSession();
  const page = resumePage((await getProfile(user.id))?.onboardingStep ?? 0);
  redirect(page ? `/baslangic/${page}` : "/profil");
}
