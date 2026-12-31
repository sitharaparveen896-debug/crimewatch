"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";

const MAIN = [
  { href: "/admin", label: "Home", exact: true },
  { href: "/admin/queue", label: "Reports" },
  { href: "/admin/flags", label: "Flags" },
  { href: "/sos", label: "SOS alerts" },
];
const MORE = [
  { href: "/admin/alerts", label: "Alerts" },
  { href: "/admin/areas", label: "Areas" },
  { href: "/admin/categories", label: "Categories & tips" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/audit", label: "Activity log" },
];

const cls = (active: boolean) =>
  `flex min-h-11 w-full items-center justify-center gap-1 rounded-xl px-2 text-center text-sm font-semibold lg:px-4 ${active ? "bg-brand text-white" : "text-muted hover:bg-tint hover:text-ink"}`;

/** Admin sections: the three everyday ones, and the rest under More. Never scrolls sideways. */
export function AdminNav() {
  const pathname = usePathname();
  // Remembers the page it was opened on, so moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const isActive = (l: { href: string; exact?: boolean }) => (l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`));
  const current = MORE.find(isActive);

  return (
    <nav aria-label="Admin sections" className="border-b border-edge bg-surface">
      <div className="w-full px-2 py-2 sm:px-3">
        <ul className="flex flex-wrap gap-1">
          {MAIN.map((l) => (
            <li key={l.href} className="min-w-min flex-1 lg:flex-none">
              <Link href={l.href} aria-current={isActive(l) ? "page" : undefined} className={cls(isActive(l))}>
                {l.label}
              </Link>
            </li>
          ))}
          <li className="min-w-min flex-1 lg:flex-none">
            <button type="button" onClick={() => setOpenOn(open ? null : pathname)} aria-expanded={open} aria-controls="admin-more" className={cls(Boolean(current))}>
              More <ChevronDown aria-hidden className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
          </li>
        </ul>
        {open && (
          <ul id="admin-more" className="mt-2 grid grid-cols-2 gap-1 border-t border-edge pt-2 sm:grid-cols-5">
            {MORE.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={isActive(l) ? "page" : undefined} className={cls(isActive(l))}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </nav>
  );
}
