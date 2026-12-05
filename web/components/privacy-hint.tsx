import { Lock, Users } from "lucide-react";

export function PrivacyHint({ kind }: { kind: "personal" | "shared" }) {
  const Icon = kind === "personal" ? Lock : Users;
  return (
    <p className="inline-flex items-center gap-1.5 text-sm text-fg-muted">
      <Icon className="size-4" aria-hidden="true" />
      {kind === "personal" ? "Yalnızca sen görürsün" : "Herkes görür"}
    </p>
  );
}
