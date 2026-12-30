import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkSameOrigin, jsonError, parseJson } from "@/lib/http";
import { readLiveWalk, sealedText, updateLiveWalk } from "@/lib/live-walk";

const ID = /^[\w-]{22}$/;
const GONE = "This walk is no longer shared.";
const schema = z.object({ token: z.string().regex(ID), data: sealedText, ended: z.boolean().default(false) });

/** Newest state for the people who have the link. Encrypted; the key is only in their link. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/walk/[id]">) {
  const { id } = await ctx.params;
  const walk = ID.test(id) ? await readLiveWalk(id) : null;
  if (!walk) return jsonError(404, GONE);
  return NextResponse.json(walk, { headers: { "cache-control": "no-store" } });
}

/** New state from the walking person's phone. */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/walk/[id]">) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const { id } = await ctx.params;
  const parsed = await parseJson(req, schema);
  if ("response" in parsed) return parsed.response;
  const { token, data, ended } = parsed.data;
  if (!ID.test(id) || !(await updateLiveWalk(id, token, data, ended))) return jsonError(404, GONE);
  return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
