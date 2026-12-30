import type { ConcernThresholds } from "@/lib/constants";

/**
 * Safety score of an area, 0 (many serious recent reports) to 100 (none).
 * A fixed calculation, so the same reports always give the same score and
 * anyone can check it. AI only explains the score, it never sets it.
 *
 * points = sum over moderator-checked reports of category weight x freshness,
 *          plus the warnings that are active in the area
 *
 * The points meet the same thresholds as the concern levels on the map, so
 * the two never disagree: a Moderate area cannot be green, a High one is red.
 */

/** Reports count fully this long, then less every day until they no longer count. */
export const FULL_DAYS = 30;
export const COUNT_DAYS = 90;
const ALERT_POINTS: Record<string, number> = { CRITICAL: 3, WARNING: 1 };

export const SAFETY_BANDS = ["LOW", "MEDIUM", "HIGH"] as const;
export type SafetyBand = (typeof SAFETY_BANDS)[number];
export const BAND_META: Record<SafetyBand, { label: string; colour: string; range: string }> = {
  LOW: { label: "Low risk", colour: "#22c55e", range: "70 to 100" },
  MEDIUM: { label: "Medium risk", colour: "#eab308", range: "40 to 69" },
  HIGH: { label: "High risk", colour: "#ef4444", range: "0 to 39" },
};
export const bandOf = (score: number): SafetyBand => (score >= 70 ? "LOW" : score >= 40 ? "MEDIUM" : "HIGH");

export function freshness(ageDays: number): number {
  if (ageDays <= FULL_DAYS) return 1;
  return Math.max(0, (COUNT_DAYS - ageDays) / (COUNT_DAYS - FULL_DAYS));
}

export function alertPoints(severities: string[]): number {
  return severities.reduce((sum, s) => sum + (ALERT_POINTS[s] ?? 0), 0);
}

export function scoreFor(points: number, t: Pick<ConcernThresholds, "moderate" | "high" | "critical">): number {
  if (points <= 0) return 100;
  const between = (from: number, to: number, high: number, low: number) => high - ((points - from) / (to - from)) * (high - low);
  const raw = points < t.moderate ? between(0, t.moderate, 100, 69) : points < t.high ? between(t.moderate, t.high, 69, 39) : points < t.critical ? between(t.high, t.critical, 39, 19) : (19 * t.critical) / points;
  // Below the threshold stays above the line, on it or past it does not.
  const cap = points >= t.high ? 39 : points >= t.moderate ? 69 : 100;
  return Math.max(0, Math.min(cap, Math.ceil(Math.round(raw * 1000) / 1000)));
}

/** Hour of the day in Kochi, wherever the server runs. */
export const hourInKochi = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).getUTCHours();

const PERIODS: [string, (h: number) => boolean][] = [
  ["Most of these happened late at night (midnight to 5 am).", (h) => h < 5],
  ["Most of these happened in the morning (5 am to noon).", (h) => h >= 5 && h < 12],
  ["Most of these happened in the afternoon (noon to 5 pm).", (h) => h >= 12 && h < 17],
  ["Most of these happened in the evening (5 pm to 9 pm).", (h) => h >= 17 && h < 21],
  ["Most of these happened at night (9 pm to midnight).", (h) => h >= 21],
];

/** Says when things happen, only if at least two reports and half of those with a time agree. */
export function usualTime(observed: (Date | null)[]): string | null {
  const hours = observed.filter((d): d is Date => d !== null).map(hourInKochi);
  const [text, n] = PERIODS.map(([p, test]) => [p, hours.filter(test).length] as const).sort((a, b) => b[1] - a[1])[0]!;
  return n >= 2 && n > hours.length / 2 ? text : null;
}
