"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/components/ui/Toast";

export function LogoutButton() {
  const router = useRouter();
  const toast = useToast();
  return (
    <button
      type="button"
      className="btn btn-secondary"
      onClick={async () => {
        const res = await apiFetch("/api/auth/logout", { method: "POST" });
        if (!res.ok) return toast(res.error.error, "error");
        toast("You have been logged out.");
        router.push("/");
        router.refresh();
      }}
    >
      <LogOut aria-hidden className="size-4" /> Log out
    </button>
  );
}
