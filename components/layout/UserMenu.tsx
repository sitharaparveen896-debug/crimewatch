"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LayoutDashboard, LogOut, ShieldCheck, User } from "lucide-react";
import type { Role } from "@/lib/constants";
import { apiFetch } from "@/lib/api-client";
import { Avatar } from "@/components/profile/Avatar";
import { useToast } from "@/components/ui/Toast";

const ROLE_LABEL: Record<Role, string> = { USER: "Citizen", ADMIN: "Admin", POLICE: "Police viewer" };

export function UserMenu({ alias, role, picture }: { alias: string; role: Role; picture: string | null }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function logout() {
    const res = await apiFetch("/api/auth/logout", { method: "POST" });
    setOpen(false);
    if (res.ok) {
      toast("You have been logged out.");
      router.push("/");
      router.refresh();
    } else {
      toast(res.error.error, "error");
    }
  }

  const itemCls = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-ink hover:bg-tint";

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="true"
        className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-ink hover:bg-tint"
      >
        <Avatar alias={alias} picture={picture} />
        <span className="site-alias hidden text-left text-sm leading-tight whitespace-nowrap sm:block lg:hidden 2xl:block">
          <span data-i18n="raw" className="block font-semibold">{alias}</span>
          <span className="block text-xs text-faint">{ROLE_LABEL[role]}</span>
        </span>
        <span className="sr-only sm:hidden lg:inline 2xl:hidden">Account menu for {alias}</span>
        <ChevronDown aria-hidden className="hidden size-4 sm:block" />
      </button>

      {open && (
        <div id={menuId} className="absolute right-0 z-[1050] mt-2 w-64 rounded-2xl bg-surface p-2 shadow-xl ring-1 ring-edge">
          <p className="px-3 py-2 text-xs text-muted">
            Signed in as <strong data-i18n="raw" className="text-ink">{alias}</strong> · {ROLE_LABEL[role]}
          </p>
          <Link href="/profile" className={itemCls} onClick={() => setOpen(false)}>
            <User aria-hidden className="size-4" /> Account and my reports
          </Link>
          {role === "ADMIN" && (
            <Link href="/admin" className={itemCls} onClick={() => setOpen(false)}>
              <LayoutDashboard aria-hidden className="size-4" /> Admin dashboard
            </Link>
          )}
          {role === "POLICE" && (
            <Link href="/police" className={itemCls} onClick={() => setOpen(false)}>
              <ShieldCheck aria-hidden className="size-4" /> Police referrals
            </Link>
          )}
          <button type="button" onClick={logout} className={`${itemCls} text-danger-ink`}>
            <LogOut aria-hidden className="size-4" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}
