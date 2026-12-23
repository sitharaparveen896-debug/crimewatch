"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Dashboard", exact: true },
  { href: "/admin/queue", label: "Queue" },
  { href: "/admin/flags", label: "Flags & comments" },
  { href: "/admin/alerts", label: "Alerts" },
  { href: "/admin/areas", label: "Areas & insights" },
  { href: "/admin/categories", label: "Categories & tips" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/audit", label: "Audit log" },
];

/** Admin section navigation; scrolls horizontally on phones instead of wrapping. */
export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin sections" className="border-b border-edge bg-surface">
      <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 py-2 sm:px-4 [scrollbar-width:none]">
        {LINKS.map((l) => {
          const active = l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);
          return (
            <li key={l.href} className="shrink-0">
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold whitespace-nowrap ${active ? "bg-brand text-white" : "text-muted hover:bg-tint hover:text-ink"}`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
