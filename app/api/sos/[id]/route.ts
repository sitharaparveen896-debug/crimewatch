import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { checkSameOrigin, jsonError, parseJson } from "@/lib/http";
import { pushSos } from "@/lib/push";
import { rateLimit, RATE_RULES } from "@/lib/rate-limit";
import { handleSos, readSos, updateSos } from "@/lib/sos-alerts";
import { spotSchema } from "@/lib/validation";

const ID = /^[\w-]{22}$/;
const GONE = "This SOS alert is over.";
const news = z.object({ token: z.string().regex(ID), spot: spotSchema.optional(), again: z.boolean().optional(), cancel: z.boolean().optional() });

/** For staff and for the trusted contacts of the person. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/sos/[id]">) {
  const { id } = await ctx.params;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const alert = ID.test(id) ? await readSos(id, auth) : null;
  if (!alert) return jsonError(404, "This SOS alert was not found.");
  return NextResponse.json({ alert }, { headers: { "cache-control": "private, no-store" } });
}

/** From the phone that sent it: a newer location, pressed again, or safe. */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/sos/[id]">) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const { id } = await ctx.params;
  const parsed = await parseJson(req, news);
  if ("response" in parsed) return parsed.response;
  if (!ID.test(id)) return jsonError(404, GONE);
  const { token, ...change } = parsed.data;
  // Saying "I am safe" must always work.
  const limited = change.cancel ? null : await rateLimit(`sos:update:${id}`, RATE_RULES.sosUpdate);
  if (limited) return limited;
  const done = await updateSos(id, token, change);
  if (!done) return jsonError(404, GONE);
  if (done.ring) after(() => pushSos(id));
  return NextResponse.json({ status: done.status }, { headers: { "cache-control": "no-store" } });
}

/** Staff: "I am responding" or "Close". */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/sos/[id]">) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const { id } = await ctx.params;
  const auth = await requireApiUser(["ADMIN", "POLICE"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, z.object({ action: z.enum(["respond", "close"]) }));
  if ("response" in parsed) return parsed.response;
  if (!ID.test(id) || !(await handleSos(id, auth.id, parsed.data.action))) return jsonError(409, "Somebody else has already done this, or the alert is over.");
  return NextResponse.json({ ok: true });
}