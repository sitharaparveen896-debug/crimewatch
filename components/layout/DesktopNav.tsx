"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PRIMARY_NAV, isActivePath } from "@/lib/nav";

export function DesktopNav() {
  // usePathname() is request data on dynamic routes: stream the active state in.
  return (
    <Suspense fallback={<DesktopNavView pathname={null} />}>
      <DesktopNavLive />
    </Suspense>
  );
}

function DesktopNavLive() {
  return <DesktopNavView pathname={usePathname()} />;
}

function DesktopNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="hidden lg:block">
      <ul className="flex items-center gap-1">
        {PRIMARY_NAV.map((item) => {
          const active = pathname !== null && isActivePath(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-xl px-2.5 text-sm font-semibold transition-colors ${
                  active ? "bg-tint-hover text-brand-strong" : "text-muted hover:bg-tint hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
