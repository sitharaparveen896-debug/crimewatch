import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";
import {
  CONCERN_SETTINGS_KEY,
  DEFAULT_CONCERN_THRESHOLDS,
  PUBLIC_STATUSES,
  concernLevelForScore,
  type ConcernLevel,
  type ConcernThresholds,
} from "@/lib/constants";

/**
 * Area concern levels from PUBLISHED/REFERRED reports only (FR-25, SRS 5.2).
 * score = Σ category.severityWeight over reports published in the window.
 * Thresholds and the default window live in lib/constants.ts and can be
 * overridden by admins (Setting table).
 */

export async function getConcernThresholds(): Promise<ConcernThresholds> {
  const row = await db.setting.findUnique({ where: { key: CONCERN_SETTINGS_KEY } });
  if (!row) return DEFAULT_CONCERN_THRESHOLDS;
  try {
    const v = JSON.parse(row.value) as Partial<ConcernThresholds>;
    return { ...DEFAULT_CONCERN_THRESHOLDS, ...v };
  } catch {
    return DEFAULT_CONCERN_THRESHOLDS;
  }
}

export interface AreaConcern {
  areaId: string;
  score: number;
  count: number;
  level: ConcernLevel;
  byCategory: { categoryId: string; count: number }[];
}

export async function getAreaConcerns(opts: { windowDays?: number; categoryId?: string } = {}): Promise<{
  thresholds: ConcernThresholds;
  windowDays: number;
  areas: Map<string, AreaConcern>;
}> {
  await io(); // reads the current time
  const thresholds = await getConcernThresholds();
  const windowDays = opts.windowDays ?? thresholds.windowDays;
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

  const [groups, categories, areas] = await Promise.all([
    db.report.groupBy({
      by: ["areaId", "categoryId"],
      where: {
        status: { in: PUBLIC_STATUSES },
        deletedAt: null,
        publishedAt: { gte: since },
        ...(opts.categoryId ? { categoryId: opts.categoryId } : {}),
      },
      _count: { _all: true },
    }),
    db.category.findMany({ select: { id: true, severityWeight: true } }),
    db.area.findMany({ where: { isActive: true }, select: { id: true } }),
  ]);
  const weight = new Map(categories.map((c) => [c.id, c.severityWeight]));

  const result = new Map<string, AreaConcern>();
  for (const a of areas) result.set(a.id, { areaId: a.id, score: 0, count: 0, level: "LOW", byCategory: [] });
  for (const g of groups) {
    const entry = result.get(g.areaId);
    if (!entry) continue;
    const n = g._count._all;
    entry.count += n;
    entry.score += n * (weight.get(g.categoryId) ?? 1);
    entry.byCategory.push({ categoryId: g.categoryId, count: n });
  }
  for (const entry of result.values()) {
    entry.score = Math.round(entry.score * 10) / 10;
    entry.level = concernLevelForScore(entry.score, thresholds);
    entry.byCategory.sort((a, b) => b.count - a.count);
  }
  return { thresholds, windowDays, areas: result };
}
