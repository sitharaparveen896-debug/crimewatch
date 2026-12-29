import { after, NextResponse, type NextRequest } from "next/server";
import { staffGuard, handleError } from "@/lib/admin/route";
import { moderateReport } from "@/lib/admin/moderation";
import { getReviewItem } from "@/lib/queries/admin";
import { jsonError, parseJson } from "@/lib/http";
import { reportActionSchema } from "@/lib/validation-admin";
import { pushDecision } from "@/lib/push";

/** Full review data for one report, including admin-only fields (UC-05). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/admin/reports/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const item = await getReviewItem((await ctx.params).id);
  if (!item) return jsonError(404, "Report not found.");
  return NextResponse.json(item, { headers: { "cache-control": "no-store" } });
}

/**
 * Moderation action (FR-33): { action: "publish" | "reject" | "request_changes" |
 * "escalate" | "unpublish" | "delete" | "merge" | "dismiss_duplicates" | "reanalyze", ... }
 */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/reports/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, reportActionSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id } = await ctx.params;
    const result = await moderateReport(id, auth.id, parsed.data);
    after(() => pushDecision(id, parsed.data.action));
    return NextResponse.json(result);
  } catch (err) {
    return handleError(err);
  }
}
