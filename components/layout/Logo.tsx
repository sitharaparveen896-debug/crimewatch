import Link from "next/link";

/** CrimeWatch mark: thin ring and arc, teal shield with a white check. */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <circle cx="24" cy="24" r="22.5" fill="none" stroke="#0F665C" strokeOpacity="0.28" strokeWidth="0.8" />
      <path d="M6.2 14.4 A20.6 20.6 0 0 1 41.8 14.4" fill="none" stroke="#0F665C" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M24 10.4 L33.6 13.9 L33 26.6 L24 33 L15 26.6 L14.4 13.9 Z" fill="#0F665C" />
      <path d="M18.4 21.3 L21.8 24.6 L29.2 16.9" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="square" strokeLinejoin="miter" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg pr-1" aria-label="CrimeWatch Kochi home">
      <LogoMark className="size-8 sm:size-9" />
      <span className="font-display text-base leading-none font-bold tracking-tight whitespace-nowrap text-ink sm:text-lg">
        CrimeWatch <span className="font-semibold text-brand">Kochi</span>
      </span>
    </Link>
  );
}
