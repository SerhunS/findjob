import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { FactsEditor } from "@/components/profile/facts-editor";
import { db } from "@/db";
import { fact } from "@/db/schema";
import { aiAvailable } from "@/lib/cv-ai";
import { getProfile } from "@/lib/profile";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "CV gerçekleri" };

export default async function GerceklerPage() {
  const { user } = await requireSession();
  const facts = await db.select({ id: fact.id, kind: fact.kind, data: fact.data }).from(fact).where(eq(fact.userId, user.id)).orderBy(asc(fact.sort), asc(fact.createdAt));
  const prof = await getProfile(user.id);
  return (
    <div className="max-w-3xl">
      <FactsEditor facts={facts as never} cv={{ aiAvailable: aiAvailable() }} order={{ name: user.name, sections: prof?.cvSectionOrder ?? null }} />
    </div>
  );
}
