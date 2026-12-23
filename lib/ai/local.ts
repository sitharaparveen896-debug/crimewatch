/**
 * Deterministic, offline "local analysis" (FR-38). Used directly when no
 * ANTHROPIC_API_KEY is configured, and as the fallback when Claude fails.
 * Pure functions: no I/O, safe to unit-test.
 */
import type { RiskLevel } from "@/lib/constants";

export type FlagType = "personal_data" | "abusive_language" | "accusation_as_fact" | "spam" | "identifying_details";

export interface ModerationFlag {
  type: FlagType;
  detail: string;
}

export interface ModerationResult {
  flags: ModerationFlag[];
  riskLevel: RiskLevel;
}

/* ---------- Personal data patterns ---------- */
// Indian mobile numbers (with optional +91 / 0 prefix, spaces or dashes) and landlines.
const PHONE = /(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}\b|\b0\d{2,4}[\s-]?\d{6,8}\b/g;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// House / door numbers and street-level addresses.
const ADDRESS = /\b(?:house|h\.?\s?no|door|flat|apartment|apt|villa|building|plot)\s*(?:no\.?|number|#)?\s*[:.]?\s*\d+[A-Z]?\b(?:,?\s+[A-Z][a-z]+\s+(?:lane|road|street|nagar|cross|junction))?|\b\d+[A-Z]?,?\s+[A-Z][a-z]+\s+(?:lane|road|street|nagar|cross)\b/gi;
// Kerala vehicle registration numbers, e.g. KL-07-AB-1234, KL 7 AB 1234.
const VEHICLE = /\bKL[\s-]?\d{1,2}[\s-]?[A-Z]{0,3}[\s-]?\d{3,4}\b/gi;
// Phrases that introduce a named person.
const NAMED_PERSON =
  /\b(?:named|called|name is|known as|mr\.?|mrs\.?|ms\.?|shri|smt\.?)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g;
const AADHAAR = /\b\d{4}\s?\d{4}\s?\d{4}\b/g;

/* ---------- Tone patterns ---------- */
const ABUSIVE = [
  "idiot", "stupid", "bastard", "scum", "moron", "pig", "dog", "fool", "rascal", "loser", "shut up", "kill him", "beat him", "teach him a lesson",
];
const ACCUSATION =
  /\b(?:he|she|they|this (?:man|woman|guy|person)|the (?:owner|shopkeeper|driver|neighbou?r))\s+(?:is|are)\s+(?:definitely|surely|certainly|obviously|clearly)?\s*(?:a\s+)?(?:criminal|thief|dealer|drug dealer|peddler|trafficker|rapist|fraud|scammer|selling drugs|stealing)|\bdefinitely\s+(?:selling|stealing|dealing|trafficking)|\beveryone should (?:avoid|beat|boycott) (?:him|her|them)\b/gi;
const SPAM = /\b(?:click here|buy now|whatsapp me|dm me|earn \d+|free money|lottery|promo code|visit my)\b|https?:\/\/\S+/gi;

function uniq(list: string[]) {
  return [...new Set(list.map((s) => s.trim()))].filter(Boolean);
}

export function localModerate(text: string): ModerationResult {
  const flags: ModerationFlag[] = [];

  const phones = uniq(text.match(PHONE) ?? []).filter((p) => p.replace(/\D/g, "").length >= 10);
  if (phones.length) flags.push({ type: "personal_data", detail: `Phone number(s): ${phones.join(", ")}` });
  const emails = uniq(text.match(EMAIL) ?? []);
  if (emails.length) flags.push({ type: "personal_data", detail: `Email address(es): ${emails.join(", ")}` });
  const aadhaar = uniq(text.match(AADHAAR) ?? []).filter((n) => !phones.some((p) => p.includes(n)));
  if (aadhaar.length) flags.push({ type: "personal_data", detail: "Possible ID number (12 digits)" });
  const names = uniq([...text.matchAll(NAMED_PERSON)].map((m) => m[1] ?? ""));
  if (names.length) flags.push({ type: "personal_data", detail: `Named individual(s): ${names.join(", ")}` });
  const addresses = uniq(text.match(ADDRESS) ?? []);
  if (addresses.length) flags.push({ type: "identifying_details", detail: `Specific address: ${addresses.join("; ")}` });
  const vehicles = uniq(text.match(VEHICLE) ?? []);
  if (vehicles.length) flags.push({ type: "identifying_details", detail: `Vehicle number(s): ${vehicles.join(", ")}` });

  const lower = text.toLowerCase();
  const abusive = ABUSIVE.filter((w) => new RegExp(`\\b${w.replace(/ /g, "\\s+")}\\b`, "i").test(lower));
  if (abusive.length) flags.push({ type: "abusive_language", detail: `Abusive or violent wording: ${abusive.join(", ")}` });

  const accusations = uniq(text.match(ACCUSATION) ?? []);
  if (accusations.length) flags.push({ type: "accusation_as_fact", detail: `Stated as fact: "${accusations[0]}"` });

  const spam = uniq(text.match(SPAM) ?? []);
  if (spam.length) flags.push({ type: "spam", detail: `Promotional content or links: ${spam.slice(0, 3).join(", ")}` });

  return { flags, riskLevel: riskFromFlags(flags) };
}

export function riskFromFlags(flags: ModerationFlag[]): RiskLevel {
  const types = new Set(flags.map((f) => f.type));
  if (types.has("personal_data") || types.has("abusive_language") || (types.has("accusation_as_fact") && types.size > 1)) return "high";
  if (types.size > 0) return "medium";
  return "low";
}

const RISK_ORDER: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2 };
export function maxRisk(a: RiskLevel, b: RiskLevel): RiskLevel {
  return RISK_ORDER[a] >= RISK_ORDER[b] ? a : b;
}

/** Union of two flag lists, dropping exact repeats. */
export function mergeFlags(a: ModerationFlag[], b: ModerationFlag[]): ModerationFlag[] {
  const seen = new Set<string>();
  return [...a, ...b].filter((f) => {
    const key = `${f.type}|${f.detail.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* Redaction (admin edit-for-safety helper and summary input)          */
/* ------------------------------------------------------------------ */

/** Replace phone numbers, emails, ID numbers, vehicle numbers, addresses and introduced names. */
export function redactPersonalData(text: string): string {
  return text
    .replace(EMAIL, "[email removed]")
    .replace(PHONE, (m) => (m.replace(/\D/g, "").length >= 10 ? "[phone removed]" : m))
    .replace(AADHAAR, "[ID removed]")
    .replace(VEHICLE, "[vehicle number removed]")
    .replace(ADDRESS, "[address removed]")
    .replace(NAMED_PERSON, (m, name: string) => m.replace(name, "[name removed]"));
}

/* ------------------------------------------------------------------ */
/* Category suggestion: keyword matching (FR-38)                       */
/* ------------------------------------------------------------------ */

/** Word stems per category slug. Matched at word starts, case-insensitive. */
const CATEGORY_KEYWORDS: Record<string, string[]> = {
  "drug-trafficking": ["drug", "ganja", "cannabis", "mdma", "narcotic", "peddl", "hashish", "brown sugar", "substance", "syringe", "smuggl"],
  "human-trafficking": ["traffick", "passport", "overseas job", "job offer", "forced labo", "held against", "kidnap", "missing child", "begging racket", "bonded"],
  harassment: ["harass", "stalk", "catcall", "eve teas", "grop", "molest", "lewd", "follow", "passes comment", "passing comment", "uncomfortable", "intimidat"],
  cybercrime: ["otp", "upi", "phishing", "scam call", "fraud call", "hack", "password", "loan app", "kyc", "cyber", "suspicious link", "fake website", "sms", "online fraud"],
  "theft-robbery": ["theft", "thief", "stole", "snatch", "pickpocket", "robbery", "robbed", "burglar", "break-in", "broke into", "chain snatch", "wallet"],
  "public-nuisance": ["drunk", "intoxicat", "noise", "loud music", "brawl", "fight", "litter", "nuisance", "public drinking", "rowdy", "garbage", "dumping"],
  "traffic-safety": ["accident", "signal", "speeding", "rash driv", "helmet", "pothole", "crossing", "pedestrian", "overspeed", "wrong side", "traffic", "zebra"],
};

export interface CategorySuggestion {
  slug: string;
  confidence: number;
}

/** Best keyword match among the allowed slugs; "other" when nothing matches. */
export function suggestCategory(text: string, allowedSlugs?: string[]): CategorySuggestion {
  const lower = text.toLowerCase();
  let best: CategorySuggestion = { slug: "other", confidence: 0.2 };
  let bestHits = 0;
  for (const [slug, words] of Object.entries(CATEGORY_KEYWORDS)) {
    if (allowedSlugs && !allowedSlugs.includes(slug)) continue;
    const hits = words.filter((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")}`, "i").test(lower)).length;
    if (hits > bestHits) {
      bestHits = hits;
      best = { slug, confidence: Math.min(0.9, 0.4 + 0.15 * hits) };
    }
  }
  if (allowedSlugs && !allowedSlugs.includes(best.slug)) best = { slug: allowedSlugs[0] ?? "other", confidence: 0.1 };
  return best;
}

/* ------------------------------------------------------------------ */
/* Extractive, neutral summary (FR-38)                                 */
/* ------------------------------------------------------------------ */

// Certainty words that turn a concern into an allegation; dropped from summaries.
const CERTAINTY = /\b(?:definitely|surely|certainly|obviously|clearly|100%|for sure)\s+/gi;

// Sentences that point at one identifiable person or household even after redaction.
const POINTING = /\b(?:avoid|boycott|beat|expose|shame)\s+(?:him|her|them)\b|\b(?:his|her)\s+(?:phone|number|house|home|address|shop|car|bike)\b|\b(?:he|she)\s+lives\b/i;

/**
 * Neutral summary built only from sentences that are safe to show: any
 * sentence with personal data, identifying details, abuse, an accusation
 * stated as fact or a pointer at one person is left out entirely rather
 * than half-redacted. If nothing safe remains, a generic line is used.
 */
export function extractiveSummary(input: { title: string; description: string; areaName?: string; categoryName?: string }): string {
  const text = input.description.replace(/\s+/g, " ").trim().replace(CERTAINTY, "");
  const sentences = text.match(/[^.!?]+[.!?]?/g)?.map((s) => s.trim()).filter((s) => s.length > 3) ?? [];
  const safe = sentences.filter((s) => localModerate(s).flags.length === 0 && !POINTING.test(s));
  let body = "";
  for (const s of safe) {
    if ((body + " " + s).length > 240 && body) break;
    body = body ? `${body} ${s}` : s;
  }
  if (body.length > 260) body = `${body.slice(0, 257).trimEnd()}…`;
  const what = input.categoryName ? `${input.categoryName} concern` : "Concern";
  const where = input.areaName ? ` reported in ${input.areaName}` : " reported";
  if (!body) {
    const withheld = safe.length < sentences.length ? " Identifying details in the report were left out of this summary." : "";
    return `${what}${where}.${withheld}`;
  }
  return `${what}${where}: ${body}`;
}

/* ------------------------------------------------------------------ */
/* Duplicate detection (FR-37): token-set similarity                   */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set(
  "the a an and or but of to in on at for with from by is are was were be been being this that these those it its as near very there their they them we our you your have has had not no some any about into over after before during more most such than then so just also only can could would should will".split(" "),
);

export function tokenize(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t))
    .map((t) => (t.length > 4 && t.endsWith("s") ? t.slice(0, -1) : t));
  return new Set(tokens);
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/** 0..1, weighted towards title overlap. */
export function textSimilarity(a: { title: string; description: string }, b: { title: string; description: string }): number {
  const all = jaccard(tokenize(`${a.title} ${a.description}`), tokenize(`${b.title} ${b.description}`));
  const titles = jaccard(tokenize(a.title), tokenize(b.title));
  return Math.round((0.55 * all + 0.45 * titles) * 100) / 100;
}

export interface DuplicateMatch {
  reportId: string;
  title: string;
  status: string;
  score: number;
}

export const DUPLICATE_THRESHOLD = 0.3;
export const DUPLICATE_WINDOW_DAYS = 30;

/** Candidates must already be filtered to the same area and category in the time window. */
export function findDuplicates(
  target: { id: string; title: string; description: string },
  candidates: { id: string; title: string; description: string; status: string }[],
): DuplicateMatch[] {
  return candidates
    .filter((c) => c.id !== target.id)
    .map((c) => ({ reportId: c.id, title: c.title, status: c.status, score: textSimilarity(target, c) }))
    .filter((m) => m.score >= DUPLICATE_THRESHOLD)
    .sort((x, y) => y.score - x.score)
    .slice(0, 3);
}

/* ------------------------------------------------------------------ */
/* Full local analysis: the same fields Claude returns (FR-36/FR-38)   */
/* ------------------------------------------------------------------ */

export interface ReportAnalysis {
  source: "CLAUDE" | "LOCAL";
  model: string | null;
  suggestedCategorySlug: string;
  confidence: number;
  summary: string;
  riskLevel: RiskLevel;
  flags: ModerationFlag[];
}

export interface AnalysisInput {
  title: string;
  description: string;
  areaName: string;
  categories: { slug: string; name: string }[];
}

export function localAnalyzeReport(input: AnalysisInput): ReportAnalysis {
  const text = `${input.title}\n${input.description}`;
  const moderation = localModerate(text);
  const suggestion = suggestCategory(text, input.categories.map((c) => c.slug));
  const categoryName = input.categories.find((c) => c.slug === suggestion.slug)?.name;
  return {
    source: "LOCAL",
    model: null,
    suggestedCategorySlug: suggestion.slug,
    confidence: suggestion.confidence,
    summary: extractiveSummary({ title: input.title, description: input.description, areaName: input.areaName, categoryName }),
    riskLevel: moderation.riskLevel,
    flags: moderation.flags,
  };
}
