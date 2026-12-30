import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { getConcernThresholds } from "@/lib/concern";
import { PUBLIC_STATUSES } from "@/lib/constants";
import { relativeTime } from "@/lib/format";
import { getActiveAlerts } from "@/lib/queries/alerts";
import { alertPoints, bandOf, COUNT_DAYS, freshness, FULL_DAYS, scoreFor, usualTime, type SafetyBand } from "@/lib/safety-score";

export interface Threat {
  slug: string;
  name: string;
  icon: string;
  colour: string;
  count: number;
  /** What to do about it. */
  tip: string;
}

export interface AreaSafety {
  id: string;
  slug: string;
  name: string;
  score: number;
  band: SafetyBand;
  /** Moderator-checked reports of the last 90 days. */
  count: number;
  demo: boolean;
  /** Weighing most first, at most three. */
  threats: Threat[];
  /** When most of it happens, if the reports agree. */
  time: string | null;
  trend: "more" | "fewer" | "same" | null;
  /** Warnings that are active in this area. */
  alerts: string[];
  /** "2 days ago" */
  newest: string | null;
  /** Changes with every new, edited or withdrawn report and every alert. */
  mark: string;
}

const DAY = 86_400_000;

/** The scores of all areas, lowest first. Worked out from the database every time, so a newly published report counts at once. */
export async function getSafetyScores(): Promise<AreaSafety[]> {
  await io(); // reads the current time
  const now = Date.now();
  const [thresholds, areas, categories, reports, alerts] = await Promise.all([
    getConcernThresholds(),
    db.area.findMany({ where: { isActive: true }, select: { id: true, slug: true, name: true } }),
    db.category.findMany({ select: { id: true, slug: true, name: true, icon: true, colour: true, severityWeight: true, safetyTip: true } }),
    db.report.findMany({
      where: { status: { in: PUBLIC_STATUSES }, deletedAt: null, publishedAt: { gte: new Date(now - COUNT_DAYS * DAY) } },
      orderBy: { publishedAt: "desc" },
      select: { id: true, areaId: true, categoryId: true, publishedAt: true, observedAt: true, updatedAt: true, isDemo: true },
    }),
    getActiveAlerts({ limit: 100 }),
  ]);
  const category = new Map(categories.map((c) => [c.id, c]));

  return areas
    .map((area): AreaSafety => {
      const mine = reports.filter((r) => r.areaId === area.id);
      const warnings = alerts.filter((a) => a.area?.slug === area.slug && a.severity !== "INFO");
      const byCategory = new Map<string, { points: number; count: number }>();
      let points = alertPoints(warnings.map((a) => a.severity));
      let recent = 0;
      let before = 0;
      for (const r of mine) {
        const age = (now - (r.publishedAt?.getTime() ?? now)) / DAY;
        const p = (category.get(r.categoryId)?.severityWeight ?? 1) * freshness(age);
        points += p;
        const c = byCategory.get(r.categoryId) ?? { points: 0, count: 0 };
        byCategory.set(r.categoryId, { points: c.points + p, count: c.count + 1 });
        if (age <= FULL_DAYS) recent++;
        else if (age <= 2 * FULL_DAYS) before++;
      }
      const score = scoreFor(points, thresholds);
      return {
        ...area,
        score,
        band: bandOf(score),
        count: mine.length,
        demo: mine.some((r) => r.isDemo),
        threats: [...byCategory]
          .sort((a, b) => b[1].points - a[1].points || b[1].count - a[1].count)
          .flatMap(([id, { count }]) => {
            const c = category.get(id);
            return c ? [{ slug: c.slug, name: c.name, icon: c.icon, colour: c.colour, count, tip: c.safetyTip }] : [];
          })
          .slice(0, 3),
        time: usualTime(mine.map((r) => r.observedAt)),
        // Without an earlier month there is nothing to compare with.
        trend: before === 0 ? null : recent > before ? "more" : recent < before ? "fewer" : "same",
        alerts: warnings.map((a) => a.title),
        newest: mine[0]?.publishedAt ? relativeTime(mine[0].publishedAt) : null,
        mark: [...mine.map((r) => `${r.id}${r.updatedAt.getTime()}`), ...warnings.map((a) => a.id)].sort().join(),
      };
    })
    .sort((a, b) => a.score - b.score || b.count - a.count || a.name.localeCompare(b.name));
}
