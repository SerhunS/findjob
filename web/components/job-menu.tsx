"use client";
import { MoreHorizontal } from "lucide-react";
import * as React from "react";
import { hideJob } from "@/app/(app)/ilanlar/actions";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** Kart "…" menüsü: ikincil işlemler. */
export function JobMenu({ jobId }: { jobId: string }) {
  const [pending, start] = React.useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label="Diğer işlemler" disabled={pending}>
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => start(() => hideJob(jobId))}>Bana uygun değil</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
