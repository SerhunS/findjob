import { Star } from "lucide-react";
import { toggleInterest } from "@/app/(app)/ilgilendiklerim/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Yıldız: ilanda "İlgileniyorum", firmada "Hedef firma" / "Hedeflerimde". Form eylemi: JS olmadan da çalışır. */
export function InterestButton({ type, id, on, size = "sm" }: { type: "job" | "company"; id: string; on: boolean; size?: "sm" | "default" }) {
  return (
    <form action={toggleInterest.bind(null, type, id)}>
      <Button type="submit" variant="outline" size={size} aria-pressed={on} className={cn(on && "border-accent")}>
        <Star className={cn(on && "fill-accent-text text-accent-text")} aria-hidden="true" />
        {type === "company" ? (on ? "Hedeflerimde" : "Hedef firma") : "İlgileniyorum"}
      </Button>
    </form>
  );
}
