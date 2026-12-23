import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { getActiveAlerts } from "@/lib/queries/alerts";

/** Active alerts only; expired or not-yet-started alerts never appear (FR-29, AC-10). `?area=<slug>` adds city-wide alerts. */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("area");
  let areaId: string | undefined;
  if (slug) {
    const area = await db.area.findFirst({ where: { slug, isActive: true }, select: { id: true } });
    if (!area) return jsonError(404, "Unknown area.");
    areaId = area.id;
  }
  const alerts = await getActiveAlerts({ areaId, limit: 50 });
  return NextResponse.json({ alerts });
}
