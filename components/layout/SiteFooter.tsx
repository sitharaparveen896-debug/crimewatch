import Link from "next/link";
import { EMERGENCY_NUMBERS } from "@/lib/constants";
import { LogoMark } from "@/components/layout/Logo";

const GROUPS = [
  {
    title: "Explore",
    links: [
      ["/map", "Safety map"],
      ["/safety", "Safety scores"],
      ["/walk", "Walk With Me"],
      ["/alerts", "Alerts"],
      ["/tips", "Safety tips"],
    ],
  },
  {
    title: "Reports",
    links: [
      ["/report", "Report a concern"],
      ["/track", "Track a report"],
      ["/profile", "My reports"],
    ],
  },
  {
    title: "About",
    links: [
      ["/about", "How it works"],
      ["/privacy", "Privacy"],
      ["/terms", "Terms"],
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-10 overflow-hidden bg-brand-strong pb-24 text-white lg:pb-0">
      <div className="grid grid-cols-1 gap-x-8 gap-y-8 px-3 pt-10 pb-8 sm:px-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.75fr)] lg:pt-14">
        <div>
          <Link href="/" aria-label="CrimeWatch Kochi home" className="inline-flex items-center gap-3 rounded-2xl sm:gap-4">
            <LogoMark light className="size-20 shrink-0 sm:size-28" />
            <span className="site-big-name font-display text-[2rem] leading-[1.02] font-extrabold tracking-tight sm:text-5xl lg:text-[2.5rem] xl:text-5xl">
              CrimeWatch
              <span className="block text-[#8fe3d3]">Kochi</span>
            </span>
          </Link>
          <p className="mt-5 max-w-xl text-base text-[#e3f6f2]">
            Reviewed community reports and safety information, not official crime statistics or findings. Moderators check every report and no one is named.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
          {GROUPS.map((g) => (
            <nav key={g.title} aria-label={g.title}>
              <p className="font-display text-lg font-bold">{g.title}</p>
              <ul className="mt-1">
                {g.links.map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="inline-flex min-h-11 items-center text-base text-[#e3f6f2] underline-offset-4 hover:text-white hover:underline">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          <div>
            <p className="font-display text-lg font-bold">Emergency</p>
            <ul className="mt-1">
              {EMERGENCY_NUMBERS.map((n) => (
                <li key={n.number}>
                  <a href={`tel:${n.number}`} className="inline-flex min-h-11 items-center gap-1.5 text-base text-[#e3f6f2] underline-offset-4 hover:text-white hover:underline">
                    <strong className="min-w-11 text-lg whitespace-nowrap text-[#ffe08a] tabular-nums">{n.number}</strong> {n.short}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="mx-3 flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-white/25 py-4 text-sm text-[#e3f6f2] sm:mx-5">
        <p>© CrimeWatch Kochi. This site does not replace reporting to the police.</p>
        <p className="font-semibold text-white">Designed and developed by Sithara Parveen</p>
      </div>

      {/* Watermark: 16 letters of Bebas Neue are about 5.9 em wide, so 16.4vw fills the width. */}
      <p aria-hidden data-i18n="raw" className="watermark -mb-[1.6vw] text-center font-banner text-[16.4vw] leading-[0.82] whitespace-nowrap select-none">
        {[..."CrimeWatch Kochi"].map((letter, i) =>
          letter === " " ? (
            " "
          ) : (
            <span key={i} data-i18n="raw" data-letter={letter} style={{ animationDelay: `${i * 0.16}s` }}>
              {letter}
            </span>
          ),
        )}
      </p>
    </footer>
  );
}
