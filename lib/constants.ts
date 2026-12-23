/**
 * Shared enums and configuration for CrimeWatch Kochi.
 * Stored as strings in SQLite; these unions are the single source of truth.
 */

export const ROLES = ["USER", "ADMIN", "POLICE"] as const;
export type Role = (typeof ROLES)[number];

export const REPORT_STATUSES = [
  "PENDING",
  "IN_REVIEW",
  "CHANGES_REQUESTED",
  "PUBLISHED",
  "REFERRED",
  "REJECTED",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** Statuses visible to the public (feed, search, map aggregation). SRS 5.2 */
export const PUBLIC_STATUSES: ReportStatus[] = ["PUBLISHED", "REFERRED"];

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  PENDING: "Pending review",
  IN_REVIEW: "In review",
  CHANGES_REQUESTED: "Changes requested",
  PUBLISHED: "Published",
  REFERRED: "Published · referred",
  REJECTED: "Not published",
};

export const COMMENT_STATUSES = ["VISIBLE", "HIDDEN", "PENDING"] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export const REACTION_TYPES = ["CONCERNED", "HELPFUL", "STAY_SAFE"] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];
export const REACTION_LABEL: Record<ReactionType, string> = {
  CONCERNED: "Concerned",
  HELPFUL: "Helpful",
  STAY_SAFE: "Stay safe",
};

export const ALERT_SEVERITIES = ["INFO", "WARNING", "CRITICAL"] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

export const POLICE_STATUSES = ["RECEIVED", "UNDER_REVIEW", "CLOSED"] as const;
export type PoliceStatus = (typeof POLICE_STATUSES)[number];
export const POLICE_STATUS_LABEL: Record<PoliceStatus, string> = {
  RECEIVED: "Received",
  UNDER_REVIEW: "Under review",
  CLOSED: "Closed",
};

export const FLAG_STATUSES = ["OPEN", "RESOLVED", "DISMISSED"] as const;
export type FlagStatus = (typeof FLAG_STATUSES)[number];

export const RISK_LEVELS = ["low", "medium", "high"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

/* ------------------------------------------------------------------ */
/* Categories (SRS FR-20). Seeded into the Category table; admins may  */
/* rename/deactivate. severityWeight feeds the concern-level score.    */
/* ------------------------------------------------------------------ */

export interface CategorySeed {
  slug: string;
  name: string;
  icon: string;
  colour: string;
  severityWeight: number;
  safetyTip: string;
}

export const DEFAULT_CATEGORIES: CategorySeed[] = [
  {
    slug: "drug-trafficking",
    name: "Drug trafficking",
    icon: "pill",
    colour: "#7c3aed",
    severityWeight: 3,
    safetyTip:
      "Never accept packages or rides from strangers. Report suspected drug activity to the Kerala Police anti-narcotics helpline or 112 — do not confront anyone yourself.",
  },
  {
    slug: "human-trafficking",
    name: "Human trafficking",
    icon: "users",
    colour: "#be123c",
    severityWeight: 3,
    safetyTip:
      "Be wary of job offers that seem too good to be true or ask you to hand over your passport or ID. If someone appears to be held against their will, call 112 immediately.",
  },
  {
    slug: "harassment",
    name: "Harassment",
    icon: "alert",
    colour: "#db2777",
    severityWeight: 2,
    safetyTip:
      "Stay in well-lit, busy areas and share your live location with someone you trust. Women can call the 1091 helpline or 112 at any time.",
  },
  {
    slug: "cybercrime",
    name: "Cybercrime",
    icon: "shield",
    colour: "#0369a1",
    severityWeight: 1.5,
    safetyTip:
      "Never share OTPs, UPI PINs or passwords. Banks and police never ask for them by phone. Report online fraud on 1930 or cybercrime.gov.in as fast as possible.",
  },
  {
    slug: "theft-robbery",
    name: "Theft / robbery",
    icon: "bag",
    colour: "#b45309",
    severityWeight: 2,
    safetyTip:
      "Keep bags zipped and in front of you in crowds, avoid displaying phones near road edges, and lock two-wheelers with a disc lock.",
  },
  {
    slug: "public-nuisance",
    name: "Public nuisance",
    icon: "megaphone",
    colour: "#4d7c0f",
    severityWeight: 1,
    safetyTip:
      "Avoid engaging with intoxicated or aggressive groups. Move away and inform the local police station's non-emergency line.",
  },
  {
    slug: "traffic-safety",
    name: "Traffic safety",
    icon: "car",
    colour: "#0f766e",
    severityWeight: 1,
    safetyTip:
      "Use marked crossings, wear a helmet and seatbelt, and avoid poorly lit stretches when walking at night.",
  },
  {
    slug: "other",
    name: "Other",
    icon: "dots",
    colour: "#475569",
    severityWeight: 1,
    safetyTip:
      "If something feels unsafe, trust your instincts, move to a public place and call 112 in an emergency.",
  },
];

/* ------------------------------------------------------------------ */
/* Concern levels (SRS 3.6, FR-25)                                     */
/*                                                                     */
/* score = sum of category.severityWeight over PUBLISHED/REFERRED      */
/*         reports in the area within the window (default 30 days)     */
/*                                                                     */
/*   score <  moderate            -> Low       (green)                 */
/*   moderate <= score < high     -> Moderate  (yellow)                */
/*   high     <= score < critical -> High      (orange)                */
/*   score >= critical            -> Critical  (red)                   */
/*                                                                     */
/* Defaults below; admins can change them (stored in Setting table     */
/* under CONCERN_SETTINGS_KEY).                                        */
/* ------------------------------------------------------------------ */

export const CONCERN_LEVELS = ["LOW", "MODERATE", "HIGH", "CRITICAL"] as const;
export type ConcernLevel = (typeof CONCERN_LEVELS)[number];

export interface ConcernThresholds {
  moderate: number;
  high: number;
  critical: number;
  windowDays: number;
}

export const DEFAULT_CONCERN_THRESHOLDS: ConcernThresholds = {
  moderate: 3,
  high: 6,
  critical: 10,
  windowDays: 30,
};

export const CONCERN_SETTINGS_KEY = "concern.thresholds";

export const CONCERN_META: Record<
  ConcernLevel,
  { label: string; colour: string; text: string; bg: string }
> = {
  LOW: { label: "Low", colour: "#22c55e", text: "text-green-800", bg: "bg-green-500/10 ring-1 ring-green-500/30" },
  MODERATE: { label: "Moderate", colour: "#eab308", text: "text-yellow-800", bg: "bg-yellow-500/10 ring-1 ring-yellow-500/30" },
  HIGH: { label: "High", colour: "#f97316", text: "text-orange-800", bg: "bg-orange-500/10 ring-1 ring-orange-500/30" },
  CRITICAL: { label: "Critical", colour: "#ef4444", text: "text-red-800", bg: "bg-red-500/15 ring-1 ring-red-500/40" },
};

export function concernLevelForScore(score: number, t: ConcernThresholds): ConcernLevel {
  if (score >= t.critical) return "CRITICAL";
  if (score >= t.high) return "HIGH";
  if (score >= t.moderate) return "MODERATE";
  return "LOW";
}

/* Misc */
export const FEED_PAGE_SIZE = 12;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Public alias on reports not linked to an account. */
export const ANONYMOUS_ALIAS = "Anonymous citizen";
export const SESSION_COOKIE = "cwk_session";
export const SESSION_TTL_DAYS = 7;
export const BCRYPT_COST = 12;

export const EMERGENCY_NUMBERS = [
  { label: "Police / Emergency", short: "Police", number: "112" },
  { label: "Women helpline", short: "Women", number: "1091" },
  { label: "Cybercrime", short: "Cyber", number: "1930" },
] as const;
