import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { relativeTime } from "@/lib/format";
import { getActiveAlerts } from "@/lib/queries/alerts";
import { publicReportWhere } from "@/lib/queries/feed";

export interface LiveUpdate {
  id: string;
  kind: "alert" | "report";
  /** Where it applies: an area name, or the whole city. */
  place: string;
  title: string;
  when: string;
  href: string;
}

/** What the strip under the header shows: active alerts, then the newest reviewed reports. */
export async function getLiveUpdates(): Promise<LiveUpdate[]> {
  await io(); // relative times
  const [alerts, reports] = await Promise.all([
    getActiveAlerts({ limit: 5 }),
    db.report.findMany({
      where: publicReportWhere,
      orderBy: { publishedAt: "desc" },
      take: 8,
      select: { id: true, title: true, isDemo: true, publishedAt: true, createdAt: true, area: { select: { name: true } } },
    }),
  ]);
  return [
    ...alerts.map((a) => ({ id: a.id, kind: "alert" as const, place: a.area?.name ?? "All Kochi", title: a.title, when: relativeTime(a.startsAt), href: "/alerts" })),
    ...reports.map((r) => ({ id: r.id, kind: "report" as const, place: r.area.name, title: r.isDemo ? `Demo: ${r.title}` : r.title, when: relativeTime(r.publishedAt ?? r.createdAt), href: `/posts/${r.id}` })),
  ];
}
