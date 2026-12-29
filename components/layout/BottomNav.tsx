"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as m from "motion/react-m";
import { Bell, Home, Map, Plus, User } from "lucide-react";
import { isActivePath } from "@/lib/nav";

const ITEMS = [
  { href: "/", label: "Home", Icon: Home, tone: "tone-teal" },
  { href: "/map", label: "Map", Icon: Map, tone: "tone-blue" },
  { href: "/report", label: "Report", Icon: Plus, tone: "tone-pink", primary: true },
  { href: "/alerts", label: "Alerts", Icon: Bell, tone: "tone-orange" },
  { href: "/profile", label: "Profile", Icon: User, tone: "tone-violet" },
] as const;

/**
 * Bottom tab bar for phones and tablets (< 1024 px). The SRS requires it below
 * 640 px; it stays up to 1024 px because the desktop nav links only fit at lg+.
 * Report is the prominent centre action.
 */
export function BottomNav() {
  // The pathname is request data on dynamic routes; the fallback is the same
  // bar without the active highlight, so it can be prerendered.
  return (
    <Suspense fallback={<BottomNavView pathname={null} />}>
      <BottomNavLive />
    </Suspense>
  );
}

function BottomNavLive() {
  return <BottomNavView pathname={usePathname()} />;
}

function BottomNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-[1000] border-t border-edge bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 px-2 py-1.5">
        {ITEMS.map(({ href, label, Icon, tone, ...rest }) => {
          const active = pathname !== null && isActivePath(pathname, href);
          const primary = "primary" in rest && rest.primary;
          return (
            <li key={href} className="flex justify-center">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`${tone} relative flex min-h-[3.25rem] w-full max-w-16 flex-col items-center justify-center gap-1 rounded-2xl text-[0.8125rem] font-semibold transition-colors ${
                  primary || !active ? "tone-ink" : "text-white"
                }`}
              >
                {active && !primary && <m.span layoutId="tab" aria-hidden className="tone-fill absolute inset-0 rounded-2xl" transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }} />}
                {primary ? (
                  <span className="tone-fill -mt-6 grid size-12 place-items-center rounded-full ring-4 ring-surface">
                    <Icon aria-hidden className="size-5" strokeWidth={2.5} />
                  </span>
                ) : (
                  <Icon aria-hidden className="relative size-[22px]" strokeWidth={2} />
                )}
                <span className={`site-tab whitespace-nowrap ${primary ? "-mt-0.5" : "relative"}`}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
