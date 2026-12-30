import { BAND_META, type SafetyBand } from "@/lib/safety-score";

/** Half circle that fills up to the score. Number and words say the same as the colour. */
export function ScoreDial({ score, band, className = "" }: { score: number; band: SafetyBand; className?: string }) {
  return (
    <div role="img" aria-label={`Safety score ${score} out of 100`} className={`relative ${className}`}>
      <svg viewBox="0 0 120 68" aria-hidden className="block w-full">
        <path d="M10 60a50 50 0 0 1 100 0" fill="none" stroke="var(--color-edge)" strokeWidth="14" strokeLinecap="round" />
        {score > 0 && <path d="M10 60a50 50 0 0 1 100 0" fill="none" stroke={BAND_META[band].colour} strokeWidth="14" strokeLinecap="round" pathLength={100} strokeDasharray={`${score} 200`} />}
      </svg>
      <p aria-hidden data-i18n="raw" className="absolute inset-x-0 bottom-0 text-center font-display text-[2.75rem] leading-none font-extrabold text-ink tabular-nums">
        {score}
      </p>
    </div>
  );
}

export function RiskBadge({ band }: { band: SafetyBand }) {
  return (
    <span data-band={band} className="inline-flex shrink-0 items-center rounded-full px-3 py-1 text-sm font-bold text-[#06141d]" style={{ backgroundColor: BAND_META[band].colour }}>
      {BAND_META[band].label}
    </span>
  );
}

/** Small square with the score, for lists. */
export function ScoreTile({ score, band }: { score: number; band: SafetyBand }) {
  return (
    <span className={`grid size-14 shrink-0 place-items-center rounded-xl font-display ${score === 100 ? "text-xl" : "text-2xl"} font-extrabold text-[#06141d] tabular-nums`} style={{ backgroundColor: BAND_META[band].colour }}>
      <span data-i18n="raw">{score}</span>
    </span>
  );
}
