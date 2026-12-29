import { connection, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { checkSameOrigin, clientIp, jsonError, parseJson } from "@/lib/http";
import { rateLimitAll, RATE_RULES } from "@/lib/rate-limit";
import { SESSION_COOKIE } from "@/lib/constants";
import { hashToken } from "@/lib/session";
import { isLocale } from "@/lib/i18n/core";
import { pushKey } from "@/lib/push";
import { areValidKeys, isPushEndpoint } from "@/lib/push/webpush";

const endpoint = z.string().max(1000).refine(isPushEndpoint, "This browser's push service is not supported.");
const subscribeSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }).refine(areValidKeys, "The browser's keys are not valid."),
  lang: z.string().refine(isLocale).catch("en"),
});

/** The public key a browser needs before it can subscribe. */
export async function GET() {
  await connection(); // not at build time: the key comes from the running server's secret
  return NextResponse.json({ key: pushKey().publicKey }, { headers: { "cache-control": "no-store" } });
}

/** Saves this device, or updates its language and login. Works logged out too (safety alerts only). */
export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const limited = await rateLimitAll([
    [`push:ip:${clientIp(req)}`, RATE_RULES.push],
    ["push:global", RATE_RULES.pushGlobal],
  ]);
  if (limited) return limited;
  const parsed = await parseJson(req, subscribeSchema);
  if ("response" in parsed) return parsed.response;
  const { endpoint, keys, lang } = parsed.data;

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await db.session.findFirst({ where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() }, user: { isActive: true } }, select: { id: true } }) : null;
  const data = { p256dh: keys.p256dh, auth: keys.auth, lang, sessionId: session?.id ?? null };
  await db.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...data }, update: data });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const parsed = await parseJson(req, z.object({ endpoint: z.string().max(1000) }));
  if ("response" in parsed) return parsed.response;
  if (!parsed.data.endpoint) return jsonError(400, "The address is missing.");
  await db.pushSubscription.deleteMany({ where: { endpoint: parsed.data.endpoint } });
  return NextResponse.json({ ok: true });
}
