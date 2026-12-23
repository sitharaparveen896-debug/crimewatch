import type { ReactNode } from "react";

/**
 * Deep-teal page header. Full-bleed under the top bar on phones, a rounded
 * block on larger screens. The next card on the page overlaps its lower edge,
 * so it must stay unpositioned (a positioned hero would paint over that card).
 */
export function PageHero({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="page-hero -mx-3 -mt-4 -mb-10 rounded-b-[1.75rem] px-5 pt-5 pb-14 text-white sm:mx-0 sm:mt-0 sm:rounded-[1.75rem] sm:px-7 sm:pt-7">
      <h1 className="text-2xl leading-tight font-semibold sm:text-3xl">{title}</h1>
      <div className="mt-1.5 max-w-2xl text-sm leading-relaxed text-white/85">{children}</div>
    </header>
  );
}
