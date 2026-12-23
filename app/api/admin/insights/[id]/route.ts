import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { insightActionSchema } from "@/lib/validation-admin";

/** Approve (show publicly on the area page) or withdraw an insight (FR-39). One approved insight per area at a time. */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/insights/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, insightActionSchema);
  if ("response" in parsed) return parsed.response;
  const { id } = await ctx.params;
  const insight = await db.areaInsight.findUnique({ where: { id }, select: { id: true, areaId: true } });
  if (!insight) return jsonError(404, "Insight not found.");
  const approve = parsed.data.action === "approve";
  await db.$transaction([
    ...(approve ? [db.areaInsight.updateMany({ where: { areaId: insight.areaId, approved: true, id: { not: id } }, data: { approved: false } })] : []),
    db.areaInsight.update({ where: { id }, data: { approved: approve, approvedAt: approve ? new Date() : null } }),
    auditOp({ actorId: auth.id, action: approve ? "INSIGHT_APPROVED" : "INSIGHT_WITHDRAWN", targetType: "INSIGHT", targetId: id }),
  ]);
  return NextResponse.json({ ok: true, message: approve ? "Insight approved. It now shows on the area page." : "Insight withdrawn from the area page." });
}
