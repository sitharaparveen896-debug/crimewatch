import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { checkSameOrigin, jsonError, parseJson } from "@/lib/http";
import { rateLimit, RATE_RULES } from "@/lib/rate-limit";
import { reactionSchema } from "@/lib/validation-content";
import { publicReportWhere } from "@/lib/queries/feed";
import { REACTION_TYPES, type ReactionType } from "@/lib/constants";

/**
 * Toggle a reaction (FR-17): one reaction per user per post.
 * Same type again removes it; a different type replaces it.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/reports/[id]/reactions">) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const limited = await rateLimit(`reaction:${auth.id}`, RATE_RULES.reaction);
  if (limited) return limited;

  const { id } = await ctx.params;
  const report = await db.report.findFirst({ where: { id, ...publicReportWhere }, select: { id: true } });
  if (!report) return jsonError(404, "Post not found.");

  const parsed = await parseJson(req, reactionSchema);
  if ("response" in parsed) return parsed.response;
  const { type } = parsed.data;

  const key = { reportId_userId: { reportId: id, userId: auth.id } };
  const existing = await db.reaction.findUnique({ where: key, select: { type: true } });
  let mine: ReactionType | null;
  if (existing?.type === type) {
    await db.reaction.delete({ where: key });
    mine = null;
  } else {
    await db.reaction.upsert({ where: key, create: { reportId: id, userId: auth.id, type }, update: { type } });
    mine = type;
  }

  const groups = await db.reaction.groupBy({ by: ["type"], where: { reportId: id }, _count: { _all: true } });
  const counts = Object.fromEntries(REACTION_TYPES.map((t) => [t, groups.find((g) => g.type === t)?._count._all ?? 0]));
  return NextResponse.json({ counts, mine });
}
