import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { checkSameOrigin, clientIp, jsonError, parseJson } from "@/lib/http";
import { rateLimitAll, RATE_RULES } from "@/lib/rate-limit";
import { flagSchema } from "@/lib/validation-content";
import { publicReportWhere } from "@/lib/queries/feed";

/** Anyone may flag a published post or visible comment for admin review (FR-19). */
export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const user = await getCurrentUser();
  const limited = await rateLimitAll([
    [`flag:${clientIp(req)}`, RATE_RULES.flag],
    [user ? `flag-user:${user.id}` : "flag:anon-global", user ? RATE_RULES.flag : { limit: 100, windowMs: 60 * 60 * 1000 }],
  ]);
  if (limited) return limited;

  const parsed = await parseJson(req, flagSchema);
  if ("response" in parsed) return parsed.response;
  const { targetType, targetId, reason } = parsed.data;

  const exists =
    targetType === "REPORT"
      ? await db.report.findFirst({ where: { id: targetId, ...publicReportWhere }, select: { id: true } })
      : await db.comment.findFirst({
          where: { id: targetId, status: "VISIBLE", deletedAt: null, report: publicReportWhere },
          select: { id: true },
        });
  if (!exists) return jsonError(404, "That content was not found.");

  if (user) {
    const dup = await db.flag.findFirst({ where: { targetType, targetId, reporterId: user.id, status: "OPEN" }, select: { id: true } });
    if (dup) return NextResponse.json({ ok: true, message: "You have already flagged this. A moderator will review it." });
  }

  await db.flag.create({ data: { targetType, targetId, reason, reporterId: user?.id ?? null } });
  return NextResponse.json({ ok: true, message: "Thanks. A moderator will review this." }, { status: 201 });
}
