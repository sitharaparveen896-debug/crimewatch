import type { ReactNode } from "react";

/**
 * Page header in the section's colour (see .tone-* in globals.css). Full-bleed under the top bar on phones, a rounded
 * block on larger screens. The next card on the page overlaps its lower edge,
 * so it must stay unpositioned (a positioned hero would paint over that card).
 */
export function PageHero({ title, tone = "teal", children }: { title: string; tone?: "teal" | "blue" | "pink" | "orange" | "violet" | "cyan"; children: ReactNode }) {
  return (
    <header className={`page-hero tone-${tone} -mx-3 -mt-4 -mb-10 rounded-b-[1.75rem] px-5 pt-5 pb-14 text-white sm:mx-0 sm:mt-0 sm:rounded-[1.75rem] sm:px-7 sm:pt-7`}>
      <h1 className="page-title">{title}</h1>
      <div className="mt-1.5 max-w-2xl text-sm leading-relaxed text-white">{children}</div>
    </header>
  );
}
