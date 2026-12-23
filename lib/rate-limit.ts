import "server-only";
import { jsonError } from "@/lib/http";

/**
 * In-memory fixed-window rate limiter (NFR-08). Suitable for the single
 * local Node process this app runs as; state resets on restart.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const globalStore = globalThis as unknown as { __cwkRate?: Map<string, Bucket> };
const buckets = (globalStore.__cwkRate ??= new Map<string, Bucket>());

export interface RateRule {
  limit: number;
  windowMs: number;
}

/*
 * IP keys come from X-Forwarded-For, which Next.js fills from the socket only
 * when the client did not send one, so a client can forge it. Every action
 * therefore also has a key a client cannot forge: the target account, the
 * logged-in user, or a global cap for anonymous actions.
 */
export const RATE_RULES = {
  login: { limit: 10, windowMs: 15 * 60 * 1000 },
  loginAccount: { limit: 10, windowMs: 15 * 60 * 1000 },
  register: { limit: 5, windowMs: 60 * 60 * 1000 },
  registerGlobal: { limit: 50, windowMs: 60 * 60 * 1000 },
  report: { limit: 5, windowMs: 60 * 60 * 1000 },
  reportAnonGlobal: { limit: 60, windowMs: 60 * 60 * 1000 },
  comment: { limit: 10, windowMs: 10 * 60 * 1000 },
  flag: { limit: 10, windowMs: 60 * 60 * 1000 },
  reaction: { limit: 60, windowMs: 60 * 1000 },
  track: { limit: 30, windowMs: 10 * 60 * 1000 },
  trackGlobal: { limit: 1000, windowMs: 10 * 60 * 1000 },
  resubmit: { limit: 5, windowMs: 60 * 60 * 1000 },
} satisfies Record<string, RateRule>;

/** Applies several limits; every bucket is counted, the first one over its limit answers. */
export function rateLimitAll(checks: [key: string, rule: RateRule][]): Response | null {
  let blocked: Response | null = null;
  for (const [key, rule] of checks) {
    const res = rateLimit(key, rule);
    blocked ??= res;
  }
  return blocked;
}

/** Returns a 429 response when the key is over its limit, otherwise null. */
export function rateLimit(key: string, rule: RateRule): Response | null {
  const now = Date.now();
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + rule.windowMs });
    return null;
  }
  bucket.count += 1;
  if (bucket.count > rule.limit) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
    const res = jsonError(429, `Too many attempts. Please try again in ${Math.ceil(retryAfter / 60)} minute(s).`);
    res.headers.set("Retry-After", String(retryAfter));
    return res;
  }
  return null;
}
