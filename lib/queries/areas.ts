import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { getAreaConcerns } from "@/lib/concern";
import { getActiveAlerts, type ActiveAlert } from "@/lib/queries/alerts";
import { PUBLIC_STATUSES, type ConcernLevel, type ConcernThresholds } from "@/lib/constants";

/**
 * Area-level safety data for the map, the list view, the area pages and
 * /api/areas. Everything is aggregated from reviewed (PUBLISHED/REFERRED)
 * reports only. The only location finer than an area centre is the optional pin
 * a reporter chose, rounded to about 100 m and passed by a moderator.
 */

export const MAP_WINDOWS = [7, 30, 90] as const;
export type MapWindow = (typeof MAP_WINDOWS)[number];

export interface MapFilters {
  windowDays: MapWindow;
  category: string; // slug, "" = all
}

export function parseMapFilters(sp: Record<string, string | string[] | undefined>, defaultWindow = 30): MapFilters {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
  const w = Number.parseInt(one(sp.window), 10);
  const fallback = (MAP_WINDOWS as readonly number[]).includes(defaultWindow) ? (defaultWindow as MapWindow) : 30;
  return {
    windowDays: (MAP_WINDOWS as readonly number[]).includes(w) ? (w as MapWindow) : fallback,
    category: /^[a-z0-9-]{1,60}$/.test(one(sp.category)) ? one(sp.category) : "",
  };
}

export interface AreaCategoryCount {
  slug: string;
  name: string;
  colour: string;
  icon: string;
  count: number;
}

export interface AreaSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  lat: number;
  lng: number;
  radius: number;
  level: ConcernLevel;
  score: number;
  /** Reviewed reports in the window (after the category filter). */
  count: number;
  topCategories: AreaCategoryCount[];
  /** Every category with at least one report in the window, most common first. */
  categoryCounts: AreaCategoryCount[];
  /** Area-specific active alerts (city-wide alerts are listed separately). */
  alertIds: string[];
}

export interface SafetyTipItem {
  id: string;
  title: string;
  body: string;
}

export interface AreasOverview {
  filters: MapFilters;
  thresholds: ConcernThresholds;
  categories: { slug: string; name: string; colour: string; icon: string; safetyTip: string }[];
  areas: AreaSummary[];
  alerts: ActiveAlert[];
  cityWideAlertIds: string[];
  /** Tips per category slug, for the area panel's safety instructions. */
  tips: Record<string, SafetyTipItem[]>;
  generalTips: SafetyTipItem[];
}

export async function getAreasOverview(filters: MapFilters): Promise<AreasOverview> {
  const [categories, areaRows, tipRows, alerts] = await Promise.all([
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, slug: true, name: true, colour: true, icon: true, safetyTip: true, isActive: true } }),
    db.area.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.safetyTip.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, title: true, body: true, category: { select: { slug: true } } } }),
    getActiveAlerts({ limit: 100 }),
  ]);
  const category = filters.category ? categories.find((c) => c.slug === filters.category) : undefined;
  const effective: MapFilters = { ...filters, category: category ? category.slug : "" };
  const { thresholds, areas: concerns } = await getAreaConcerns({ windowDays: filters.windowDays, categoryId: category?.id });
  const byId = new Map(categories.map((c) => [c.id, c]));

  const areas: AreaSummary[] = areaRows.map((a) => {
    const c = concerns.get(a.id);
    const categoryCounts = (c?.byCategory ?? []).flatMap((b) => {
      const cat = byId.get(b.categoryId);
      return cat ? [{ slug: cat.slug, name: cat.name, colour: cat.colour, icon: cat.icon, count: b.count }] : [];
    });
    return {
      id: a.id,
      slug: a.slug,
      name: a.name,
      description: a.description,
      lat: a.latitude,
      lng: a.longitude,
      radius: a.radiusMeters,
      level: c?.level ?? "LOW",
      score: c?.score ?? 0,
      count: c?.count ?? 0,
      topCategories: categoryCounts.slice(0, 3),
      categoryCounts,
      alertIds: alerts.filter((al) => al.area?.slug === a.slug).map((al) => al.id),
    };
  });

  const tips: Record<string, SafetyTipItem[]> = {};
  const generalTips: SafetyTipItem[] = [];
  for (const t of tipRows) {
    const item = { id: t.id, title: t.title, body: t.body };
    if (t.category) (tips[t.category.slug] ??= []).push(item);
    else generalTips.push(item);
  }

  return {
    filters: effective,
    thresholds,
    categories: categories.filter((c) => c.isActive).map(({ slug, name, colour, icon, safetyTip }) => ({ slug, name, colour, icon, safetyTip })),
    areas,
    alerts,
    cityWideAlertIds: alerts.filter((a) => !a.area).map((a) => a.id),
    tips,
    generalTips,
  };
}

export interface MapPin {
  id: string;
  title: string;
  category: string;
  colour: string;
  lat: number;
  lng: number;
}

/** Pins of published reports for the safety map, with the same filters as the shading. */
export async function getMapPins(filters: MapFilters): Promise<MapPin[]> {
  await io(); // the period reads the current time
  const rows = await db.report.findMany({
    where: {
      status: { in: PUBLIC_STATUSES },
      deletedAt: null,
      pinLat: { not: null },
      pinLng: { not: null },
      publishedAt: { gte: new Date(Date.now() - filters.windowDays * 86_400_000) },
      ...(filters.category ? { category: { slug: filters.category } } : {}),
    },
    orderBy: { publishedAt: "desc" },
    take: 200,
    select: { id: true, title: true, pinLat: true, pinLng: true, isDemo: true, category: { select: { name: true, colour: true } } },
  });
  return rows.flatMap((r) => (r.pinLat === null || r.pinLng === null ? [] : [{ id: r.id, title: r.title, category: r.isDemo ? `Demo content, ${r.category.name}` : r.category.name, colour: r.category.colour, lat: r.pinLat, lng: r.pinLng }]));
}

/** One area with its alerts, tips and approved AI insight (FR-26, FR-39). Accepts an id or a slug. */
export async function getAreaDetail(idOrSlug: string, filters: MapFilters) {
  if (!/^[a-z0-9-]{1,60}$/i.test(idOrSlug)) return null;
  const overview = await getAreasOverview(filters);
  const area = overview.areas.find((a) => a.slug === idOrSlug || a.id === idOrSlug);
  if (!area) return null;
  const insight = await db.areaInsight.findFirst({
    where: { areaId: area.id, approved: true },
    orderBy: { approvedAt: "desc" },
    select: { content: true, approvedAt: true },
  });
  let parsedInsight: { patterns: string[]; recommendations: string[]; approvedAt: string } | null = null;
  if (insight) {
    try {
      const c = JSON.parse(insight.content) as { patterns?: string[]; recommendations?: string[] };
      parsedInsight = { patterns: c.patterns ?? [], recommendations: c.recommendations ?? [], approvedAt: (insight.approvedAt ?? new Date()).toISOString() };
    } catch {
      parsedInsight = null;
    }
  }
  return {
    area,
    filters: overview.filters,
    thresholds: overview.thresholds,
    categories: overview.categories,
    alerts: overview.alerts.filter((a) => area.alertIds.includes(a.id) || overview.cityWideAlertIds.includes(a.id)),
    // One practical tip for each of the two most common categories, on top of the per-category instruction.
    tips: area.topCategories.slice(0, 2).flatMap((c) => (overview.tips[c.slug] ?? []).slice(0, 1).map((t) => ({ ...t, category: c.name }))),
    categoryTips: area.topCategories.map((c) => ({ category: c.name, slug: c.slug, tip: overview.categories.find((x) => x.slug === c.slug)?.safetyTip ?? "" })),
    generalTips: overview.generalTips,
    insight: parsedInsight,
  };
}
export type AreaDetail = NonNullable<Awaited<ReturnType<typeof getAreaDetail>>>;
