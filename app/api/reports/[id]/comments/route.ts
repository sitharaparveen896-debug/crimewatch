import { after, NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { checkSameOrigin, jsonError, parseJson } from "@/lib/http";
import { rateLimit, RATE_RULES } from "@/lib/rate-limit";
import { commentSchema } from "@/lib/validation-content";
import { getVisibleComments, publicReportWhere } from "@/lib/queries/feed";
import { escalateCommentScreening, screenComment } from "@/lib/moderation";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/reports/[id]/comments">) {
  const { id } = await ctx.params;
  const report = await db.report.findFirst({ where: { id, ...publicReportWhere }, select: { id: true } });
  if (!report) return jsonError(404, "Post not found.");
  return NextResponse.json({ comments: await getVisibleComments(id) });
}

/**
 * Add a comment (registered users, FR-16). Every comment is screened (FR-36):
 * high-risk comments (personal data, abuse) are held for moderator review
 * instead of being shown.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/reports/[id]/comments">) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const limited = await rateLimit(`comment:${auth.id}`, RATE_RULES.comment);
  if (limited) return limited;

  const { id } = await ctx.params;
  const report = await db.report.findFirst({ where: { id, ...publicReportWhere }, select: { id: true } });
  if (!report) return jsonError(404, "Post not found.");

  const parsed = await parseJson(req, commentSchema);
  if ("response" in parsed) return parsed.response;

  const screening = await screenComment(parsed.data.body);
  const held = screening.riskLevel === "high";
  const comment = await db.comment.create({
    data: {
      reportId: id,
      authorId: auth.id,
      alias: auth.alias,
      body: parsed.data.body,
      status: held ? "PENDING" : "VISIBLE",
      aiFlags: JSON.stringify(screening.flags),
      aiRiskLevel: screening.riskLevel,
    },
    select: { id: true, alias: true, body: true, createdAt: true, status: true },
  });
  if (!held) after(() => escalateCommentScreening(comment.id));

  return NextResponse.json(
    {
      comment,
      held,
      message: held
        ? "Your comment is held for moderator review because it may contain personal details or abusive language."
        : "Comment posted.",
    },
    { status: 201 },
  );
}
