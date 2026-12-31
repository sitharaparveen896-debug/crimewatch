import "server-only";
import { createHmac } from "node:crypto";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";

/**
 * Fixed-window rate limiter (NFR-08) in the database, because a serverless
 * host runs many short-lived copies of the app that share no memory. Keys can
 * contain an IP address, so only a keyed hash is stored, and expired rows are
 * deleted.
 */
const hashKey = (key: string) => createHmac("sha256", process.env.SESSION_SECRET ?? "dev-only").update(key).digest("hex");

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
  /** Password and email changes: each try checks the current password. */
  account: { limit: 10, windowMs: 15 * 60 * 1000 },
  nickname: { limit: 10, windowMs: 60 * 60 * 1000 },
  picture: { limit: 20, windowMs: 60 * 60 * 1000 },
  push: { limit: 30, windowMs: 60 * 60 * 1000 },
  pushGlobal: { limit: 1000, windowMs: 60 * 60 * 1000 },
  assistant: { limit: 30, windowMs: 10 * 60 * 1000 },
  assistantGlobal: { limit: 2000, windowMs: 10 * 60 * 1000 },
  /** Caps what the assistant can cost per day when a Claude key is set. */
  assistantClaude: { limit: 500, windowMs: 24 * 60 * 60 * 1000 },
  /** One AI text per area and state of its reports; a failed one is tried again later. */
  safetyText: { limit: 1, windowMs: 30 * 60 * 1000 },
  safetyTextDay: { limit: 100, windowMs: 24 * 60 * 60 * 1000 },
  resubmit: { limit: 5, windowMs: 60 * 60 * 1000 },
  /** SOS: generous for people with an account; guests also share one cap, because their address can be forged. */
  sos: { limit: 10, windowMs: 60 * 60 * 1000 },
  sosGuest: { limit: 5, windowMs: 60 * 60 * 1000 },
  sosGuestGlobal: { limit: 60, windowMs: 60 * 60 * 1000 },
  sosUpdate: { limit: 150, windowMs: 10 * 60 * 1000 },
  contactSearch: { limit: 60, windowMs: 10 * 60 * 1000 },
  contactAdd: { limit: 20, windowMs: 24 * 60 * 60 * 1000 },
  contactWalk: { limit: 20, windowMs: 60 * 60 * 1000 },
  /** Walk With Me: sharing a walk, and looking up a walking route. */
  walk: { limit: 20, windowMs: 60 * 60 * 1000 },
  walkGlobal: { limit: 1000, windowMs: 60 * 60 * 1000 },
  directions: { limit: 40, windowMs: 10 * 60 * 1000 },
  directionsGlobal: { limit: 400, windowMs: 10 * 60 * 1000 },
} satisfies Record<string, RateRule>;

/** Applies several limits; every bucket is counted, the first one over its limit answers. */
export async function rateLimitAll(checks: [key: string, rule: RateRule][]): Promise<Response | null> {
  const results = await Promise.all(checks.map(([key, rule]) => rateLimit(key, rule)));
  return results.find((r) => r !== null) ?? null;
}

/** Returns a 429 response when the key is over its limit, otherwise null. */
export async function rateLimit(rawKey: string, rule: RateRule): Promise<Response | null> {
  const key = hashKey(rawKey);
  const now = new Date();
  const freshReset = new Date(now.getTime() + rule.windowMs);
  // One atomic INSERT ... ON CONFLICT, so parallel requests are all counted.
  let bucket = await db.rateLimit.upsert({ where: { key }, create: { key, count: 1, resetAt: freshReset }, update: { count: { increment: 1 } } });
  if (bucket.resetAt <= now) {
    // Window over: whoever matches the old resetAt restarts it, others count on top.
    const restarted = await db.rateLimit.updateMany({ where: { key, resetAt: bucket.resetAt }, data: { count: 1, resetAt: freshReset } });
    bucket = restarted.count ? { key, count: 1, resetAt: freshReset } : await db.rateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
  }
  if (Math.random() < 0.05) await db.rateLimit.deleteMany({ where: { resetAt: { lt: now } } });
  if (bucket.count <= rule.limit) return null;
  const retryAfter = Math.max(1, Math.ceil((bucket.resetAt.getTime() - now.getTime()) / 1000));
  const res = jsonError(429, `Too many attempts. Please try again in ${Math.ceil(retryAfter / 60)} minute(s).`);
  res.headers.set("Retry-After", String(retryAfter));
  return res;
}
