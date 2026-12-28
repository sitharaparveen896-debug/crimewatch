import type { ReactNode } from "react";

/**
 * Page header in the section's flat colour (see .tone-* in globals.css). Full-bleed under the top bar on phones, a rounded
 * block on larger screens. The next card on the page overlaps its lower edge,
 * so it must stay unpositioned (a positioned hero would paint over that card).
 */
export function PageHero({ title, tone = "teal", children }: { title: string; tone?: "teal" | "blue" | "pink" | "orange" | "violet" | "cyan"; children: ReactNode }) {
  return (
    <header className={`page-hero tone-${tone} -mx-2 -mt-4 -mb-10 px-3 pt-4 pb-14 text-white sm:mx-0 sm:mt-0 sm:rounded-2xl sm:px-5 sm:pt-5`}>
      <h1 className="page-title">{title}</h1>
      <div className="mt-1.5 max-w-2xl text-base leading-relaxed text-white">{children}</div>
    </header>
  );
}
