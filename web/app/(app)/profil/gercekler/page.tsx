import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { FactsEditor } from "@/components/profile/facts-editor";
import { db } from "@/db";
import { fact } from "@/db/schema";
import { aiAvailable } from "@/lib/cv-ai";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "CV gerçekleri" };

export default async function GerceklerPage() {
  const { user } = await requireSession();
  const facts = await db.select({ id: fact.id, kind: fact.kind, data: fact.data }).from(fact).where(eq(fact.userId, user.id)).orderBy(asc(fact.createdAt));
  return (
    <div className="max-w-2xl">
      <FactsEditor facts={facts as never} cv={{ aiAvailable: aiAvailable() }} />
    </div>
  );
}
