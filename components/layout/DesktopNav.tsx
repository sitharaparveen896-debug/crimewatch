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
    <nav aria-label="Main" className="site-nav hidden lg:block">
      <ul className="flex items-center gap-1">
        {PRIMARY_NAV.map((item) => {
          const active = pathname !== null && isActivePath(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-xl px-1.5 text-sm xl:whitespace-nowrap 2xl:px-3 font-semibold transition-colors ${
                  active ? "bg-brand text-white" : "text-muted hover:bg-tint hover:text-ink"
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
