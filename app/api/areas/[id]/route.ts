import { NextResponse, type NextRequest } from "next/server";
import { getAreaDetail, parseMapFilters } from "@/lib/queries/areas";
import { getConcernThresholds } from "@/lib/concern";
import { jsonError } from "@/lib/http";

/** One area (by id or slug): level, category mix, active alerts, safety tips (FR-26). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/areas/[id]">) {
  const { id } = await ctx.params;
  const { windowDays } = await getConcernThresholds();
  const detail = await getAreaDetail(id, parseMapFilters(Object.fromEntries(req.nextUrl.searchParams), windowDays));
  if (!detail) return jsonError(404, "Area not found.");
  const { alertIds, ...area } = detail.area;
  return NextResponse.json({
    filters: detail.filters,
    area: { ...area, activeAlerts: alertIds.length },
    alerts: detail.alerts,
    safetyInstructions: detail.categoryTips,
    tips: detail.tips,
    insight: detail.insight,
  });
}
