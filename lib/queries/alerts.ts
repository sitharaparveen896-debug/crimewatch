import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";

/** Active alerts: started and not yet expired (FR-29: expired alerts auto-hide). */
export async function getActiveAlerts(opts: { areaId?: string; includeCityWide?: boolean; limit?: number } = {}) {
  await io(); // the current time is request data under Cache Components
  const now = new Date();
  return db.alert.findMany({
    where: {
      startsAt: { lte: now },
      expiresAt: { gt: now },
      ...(opts.areaId ? (opts.includeCityWide === false ? { areaId: opts.areaId } : { OR: [{ areaId: opts.areaId }, { areaId: null }] }) : {}),
    },
    orderBy: [{ startsAt: "desc" }],
    take: opts.limit ?? 20,
    select: { id: true, title: true, body: true, severity: true, expiresAt: true, startsAt: true, area: { select: { name: true, slug: true } } },
  });
}
export type ActiveAlert = Awaited<ReturnType<typeof getActiveAlerts>>[number];
