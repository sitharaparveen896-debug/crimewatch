import type { ConcernLevel } from "@/lib/constants";

/** Numbers the assistant may show. It never writes a phone number of its own. */
export const CALLS = {
  police: { label: "Police / Emergency", number: "112" },
  women: { label: "Women helpline", number: "1091" },
  cyber: { label: "Cybercrime", number: "1930" },
  child: { label: "Childline", number: "1098" },
  mind: { label: "Tele-MANAS counselling", number: "14416" },
} as const;
export type CallKey = keyof typeof CALLS;
export const CALL_KEYS = Object.keys(CALLS) as [CallKey, ...CallKey[]];

export const LINKS = {
  report: { label: "Report a concern", href: "/report" },
  track: { label: "Track a report", href: "/track" },
  map: { label: "Safety map", href: "/map" },
  alerts: { label: "Alerts & tips", href: "/alerts" },
} as const;
export type LinkKey = keyof typeof LINKS;
export const LINK_KEYS = Object.keys(LINKS) as [LinkKey, ...LinkKey[]];

export const MAX_QUESTION = 500;
/** Earlier questions and answers sent along, so "and at night?" makes sense. */
export const MAX_HISTORY = 4;

/** Reviewed, public information about one area. */
export interface AreaFacts {
  slug: string;
  name: string;
  level: ConcernLevel;
  count: number;
  windowDays: number;
  demo: boolean;
  categories: { slug: string; name: string; count: number }[];
  alerts: string[];
}

export interface AssistantReply {
  /** CLAUDE: written by AI in the visitor's language. LOCAL: prepared English texts, translated on the page. */
  source: "CLAUDE" | "LOCAL";
  urgent: boolean;
  intro: string;
  /** Shown as a card when the question is about an area. */
  area: AreaFacts | null;
  /** The question named this area, so the chat continues with it. */
  namedArea: string | null;
  risks: string[];
  steps: string[];
  avoid: string[];
  calls: CallKey[];
  links: LinkKey[];
  followups: string[];
  /** The answer needs an area and none is chosen yet. */
  askArea: boolean;
}
