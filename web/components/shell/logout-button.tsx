"use client";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSignOut } from "./sign-out";

export function LogoutButton() {
  const signOut = useSignOut();
  return (
    <Button type="button" variant="outline" className="w-fit" onClick={signOut}>
      <LogOut aria-hidden="true" />
      Çıkış yap
    </Button>
  );
}
