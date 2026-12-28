import { after, NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { checkSameOrigin, clientIp, jsonError, parseJson } from "@/lib/http";
import { rateLimitAll, RATE_RULES } from "@/lib/rate-limit";
import { normaliseTrackingCode } from "@/lib/validation-report";
import { resubmitSchema } from "@/lib/validation-admin";
import { getTrackedReport } from "@/lib/queries/track";
import { analyzeReportSafely } from "@/lib/ai/analyze";

/** Status by tracking code, no account needed (FR-12, UC-09). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/reports/track/[code]">) {
  const limited = await rateLimitAll([
    [`track:ip:${clientIp(req)}`, RATE_RULES.track],
    ["track:global", RATE_RULES.trackGlobal],
  ]);
  if (limited) return limited;

  const { code: raw } = await ctx.params;
  const code = normaliseTrackingCode(raw.replaceAll("%20", " "));
  if (!code) return jsonError(400, "That does not look like a tracking code. It looks like CW-ABCD-1234.");
  const report = await getTrackedReport(code);
  if (!report) return jsonError(404, "No report found with that tracking code. Check it and try again.");
  return NextResponse.json({ report }, { headers: { "cache-control": "no-store" } });
}

/**
 * Resubmit after a moderator requested changes (SRS 5.2: CHANGES_REQUESTED ->
 * back to PENDING). The tracking code is the credential, so anonymous
 * reporters can do this too. Triage re-runs after the response (NFR-05).
 */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/reports/track/[code]">) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const { code: raw } = await ctx.params;
  const code = normaliseTrackingCode(raw.replaceAll("%20", " "));
  if (!code) return jsonError(400, "That does not look like a tracking code. It looks like CW-ABCD-1234.");
  const limited = await rateLimitAll([
    [`resubmit:ip:${clientIp(req)}`, RATE_RULES.resubmit],
    [`resubmit:code:${code}`, RATE_RULES.resubmit],
  ]);
  if (limited) return limited;

  const parsed = await parseJson(req, resubmitSchema);
  if ("response" in parsed) return parsed.response;
  const report = await db.report.findUnique({ where: { trackingCode: code }, select: { id: true, status: true, deletedAt: true, authorId: true } });
  if (!report || report.deletedAt) return jsonError(404, "No report found with that tracking code. Check it and try again.");
  if (report.status !== "CHANGES_REQUESTED") return jsonError(409, "This report can only be edited when a moderator has asked for changes.");

  await db.$transaction([
    db.report.update({
      where: { id: report.id },
      data: { title: parsed.data.title, description: parsed.data.description, status: "PENDING", moderatorNote: null, duplicatesDismissedAt: null },
    }),
    auditOp({ actorId: report.authorId, action: "REPORT_RESUBMITTED", targetType: "REPORT", targetId: report.id }),
  ]);
  after(() => analyzeReportSafely(report.id));
  return NextResponse.json({ report: await getTrackedReport(code), message: "Resubmitted. A moderator will review your updated report." });
}
