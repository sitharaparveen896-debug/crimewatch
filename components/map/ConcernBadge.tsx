import { CONCERN_LEVELS, CONCERN_META, type ConcernLevel, type ConcernThresholds } from "@/lib/constants";

/** Concern level: coloured dot + text label, so colour is never the only signal (NFR-11). */
export function ConcernBadge({ level, size = "sm" }: { level: ConcernLevel; size?: "sm" | "md" }) {
  const m = CONCERN_META[level];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold whitespace-nowrap ${m.bg} ${m.text} ${
        size === "md" ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs"
      }`}
    >
      <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: m.colour }} />
      {m.label} concern
    </span>
  );
}

/** Explains how levels are calculated (FR-25, SRS 3.6). */
export function ConcernLegend({ thresholds, windowDays }: { thresholds: ConcernThresholds; windowDays: number }) {
  const ranges: Record<ConcernLevel, string> = {
    LOW: `score below ${thresholds.moderate}`,
    MODERATE: `${thresholds.moderate} to ${thresholds.high - 0.1}`,
    HIGH: `${thresholds.high} to ${thresholds.critical - 0.1}`,
    CRITICAL: `${thresholds.critical} or more`,
  };
  return (
    <div className="space-y-2 text-sm">
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {CONCERN_LEVELS.map((l) => (
          <li key={l} className="flex items-center gap-2">
            <span aria-hidden className="size-3 shrink-0 rounded-full ring-2 ring-white" style={{ backgroundColor: CONCERN_META[l].colour }} />
            <span>
              <span className="font-semibold text-ink">{CONCERN_META[l].label}</span>{" "}
              <span className="text-xs text-faint">({ranges[l]})</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        Score = reviewed reports in the last {windowDays} days, weighted by category severity (for example, drug or human trafficking counts 3, traffic safety counts 1).
        Pending and rejected reports never count.
      </p>
    </div>
  );
}
