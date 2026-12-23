import { NextResponse, type NextRequest } from "next/server";
import { getAreasOverview, parseMapFilters } from "@/lib/queries/areas";
import { getConcernThresholds } from "@/lib/concern";

/**
 * Areas with concern level, reviewed-report count, top categories and active
 * alerts (FR-25/26/28). ?window=7|30|90&category=<slug>
 * Area centres only: no incident or reporter locations exist to expose.
 */
export async function GET(req: NextRequest) {
  const { windowDays } = await getConcernThresholds();
  const filters = parseMapFilters(Object.fromEntries(req.nextUrl.searchParams), windowDays);
  const o = await getAreasOverview(filters);
  return NextResponse.json({
    filters: o.filters,
    thresholds: o.thresholds,
    disclaimer: "Levels reflect reviewed community reports, not official crime data. Exact incident locations are never shown.",
    areas: o.areas.map(({ alertIds, ...a }) => ({ ...a, activeAlerts: alertIds.length })),
    cityWideAlerts: o.cityWideAlertIds.length,
  });
}
