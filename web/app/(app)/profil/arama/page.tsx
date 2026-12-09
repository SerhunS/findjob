import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PrefsForm } from "@/components/profile/prefs-form";
import { TargetForm } from "@/components/profile/target-form";
import { getProfile } from "@/lib/profile";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Arama profili" };

export default async function AramaPage() {
  const { user } = await requireSession();
  const p = await getProfile(user.id);
  if (!p) redirect("/baslangic");
  return (
    <div className="grid max-w-2xl gap-6">
      <section aria-labelledby="h-hedef" className="grid gap-4 border border-line bg-surface p-5">
        <h2 id="h-hedef" className="text-lg font-semibold">Seviye, meslek ve alan</h2>
        <TargetForm initial={{ seniority: p.seniority, profession: p.profession, fields: p.fields }} />
      </section>
      <section aria-labelledby="h-tercih" className="grid gap-4 border border-line bg-surface p-5">
        <h2 id="h-tercih" className="text-lg font-semibold">Tercihler</h2>
        <PrefsForm initial={{ locations: p.locations, remoteOk: p.remoteOk, languages: p.languages }} />
      </section>
    </div>
  );
}
