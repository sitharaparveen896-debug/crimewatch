import "server-only";
import { db } from "@/lib/db";
import { getConcernThresholds } from "@/lib/concern";
import { CONCERN_META, PUBLIC_STATUSES, type ConcernLevel } from "@/lib/constants";
import { translatorFor } from "@/lib/i18n/server";
import { getAreasOverview } from "@/lib/queries/areas";

/** "Near" starts a little outside the circle on the map. */
const MARGIN_METRES = 300;

/** What a phone says when it comes near an area. The Android app reads these names too (android/…/Nearby.java). */
export interface NearbyArea {
  slug: string;
  lat: number;
  lng: number;
  /** Metres around the centre that count as near. */
  radius: number;
  /** False when there is nothing to tell: no reviewed report and no alert. */
  worth: boolean;
  /** Decides the colour and the sound. */
  level: ConcernLevel;
  /** Changes when a new alert starts, so that one is told even if the area was mentioned recently. */
  mark: string;
  title: string;
  text: string;
}

/**
 * Texts for every area, always all of them: the phone compares its own location
 * and the server never learns where it is. Reviewed information only.
 */
export async function getNearby(lang: string): Promise<NearbyArea[]> {
  const t = translatorFor(lang);
  const { windowDays } = await getConcernThresholds();
  const overview = await getAreasOverview({ windowDays: windowDays as 7 | 30 | 90, category: "" });
  const demo = await db.report.groupBy({
    by: ["areaId"],
    where: { status: { in: PUBLIC_STATUSES }, deletedAt: null, isDemo: true, publishedAt: { gte: new Date(Date.now() - windowDays * 86_400_000) } },
    _count: { _all: true },
  });
  const withDemo = new Set(demo.map((d) => d.areaId));

  return overview.areas.map((a) => {
    const alerts = overview.alerts.filter((x) => a.alertIds.includes(x.id));
    const tip = overview.categories.find((c) => c.slug === a.topCategories[0]?.slug)?.safetyTip;
    const lines = [
      ...alerts.slice(0, 2).map((x) => t(`Safety alert: ${x.title}`)),
      ...(a.count
        ? [t(`Concern level: ${CONCERN_META[a.level].label}`), t(`${a.count} reviewed report${a.count === 1 ? "" : "s"} in the last ${windowDays} days`) + (withDemo.has(a.id) ? ` (${t("includes demo posts")})` : "")]
        : []),
      ...(tip ? [t(tip)] : []),
    ];
    return {
      slug: a.slug,
      lat: a.lat,
      lng: a.lng,
      radius: a.radius + MARGIN_METRES,
      worth: a.count > 0 || alerts.length > 0,
      level: a.level,
      mark: [...a.alertIds].sort().join(","),
      title: t(`You are near ${a.name}`),
      text: lines.join("\n"),
    };
  });
}
