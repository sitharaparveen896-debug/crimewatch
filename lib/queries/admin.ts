import "server-only";
import type { Prisma } from "@prisma/client";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { REPORT_STATUSES, type ReportStatus, type RiskLevel } from "@/lib/constants";
import type { DuplicateMatch, ModerationFlag } from "@/lib/ai/local";

/* ------------------------------------------------------------------ */
/* Queue (FR-32)                                                       */
/* ------------------------------------------------------------------ */

export const QUEUE_VIEWS = ["open", "flagged", "all", ...REPORT_STATUSES] as const;
export type QueueView = (typeof QUEUE_VIEWS)[number];
export const OPEN_STATUSES: ReportStatus[] = ["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"];

export interface QueueFilters {
  view: QueueView;
  category: string;
  area: string;
  q: string;
}

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

export function parseQueueFilters(sp: Raw): QueueFilters {
  const view = one(sp.view) as QueueView;
  const slug = (v: string) => (/^[a-z0-9-]{1,60}$/.test(v) ? v : "");
  return {
    view: (QUEUE_VIEWS as readonly string[]).includes(view) ? view : "open",
    category: slug(one(sp.category)),
    area: slug(one(sp.area)),
    q: one(sp.q).slice(0, 100),
  };
}

function parseJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

const RISK_RANK: Record<string, number> = { high: 2, medium: 1, low: 0 };

export interface QueueItem {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  escalated: boolean;
  category: { name: string; slug: string; colour: string; icon: string };
  area: { name: string; slug: string };
  hasImage: boolean;
  anonymous: boolean;
  openFlags: number;
  ai: {
    source: string;
    riskLevel: RiskLevel;
    flagCount: number;
    flagTypes: string[];
    suggestedCategory: string | null;
    summary: string;
    duplicates: number;
  } | null;
}

export async function getQueue(f: QueueFilters): Promise<{ items: QueueItem[]; total: number }> {
  const where: Prisma.ReportWhereInput = { deletedAt: null };
  const flaggedIds =
    f.view === "flagged"
      ? (await db.flag.findMany({ where: { status: "OPEN", targetType: "REPORT" }, select: { targetId: true } })).map((x) => x.targetId)
      : null;
  if (f.view === "open") where.status = { in: OPEN_STATUSES };
  else if (f.view === "flagged") where.id = { in: flaggedIds ?? [] };
  else if (f.view !== "all") where.status = f.view;
  if (f.category) where.category = { slug: f.category };
  if (f.area) where.area = { slug: f.area };
  if (f.q) where.OR = [{ title: { contains: f.q, mode: "insensitive" } }, { description: { contains: f.q, mode: "insensitive" } }, { trackingCode: { contains: f.q.toUpperCase() } }];

  const [rows, total, cats] = await Promise.all([
    db.report.findMany({
      where,
      orderBy: { createdAt: "asc" },
      take: 200,
      select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        escalatedAt: true,
        imagePath: true,
        authorId: true,
        duplicatesDismissedAt: true,
        category: { select: { name: true, slug: true, colour: true, icon: true } },
        area: { select: { name: true, slug: true } },
        analyses: { orderBy: { createdAt: "desc" }, take: 1, select: { source: true, riskLevel: true, riskFlags: true, suggestedCategorySlug: true, summary: true, duplicates: true } },
      },
    }),
    db.report.count({ where }),
    db.category.findMany({ select: { slug: true, name: true } }),
  ]);
  const flagCounts = await db.flag.groupBy({ by: ["targetId"], where: { status: "OPEN", targetType: "REPORT", targetId: { in: rows.map((r) => r.id) } }, _count: { _all: true } });
  const flagsBy = new Map(flagCounts.map((g) => [g.targetId, g._count._all]));
  const catName = new Map(cats.map((c) => [c.slug, c.name]));

  const items: QueueItem[] = rows.map((r) => {
    const a = r.analyses[0];
    const flags = parseJson<ModerationFlag[]>(a?.riskFlags, []);
    return {
      id: r.id,
      title: r.title,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      escalated: Boolean(r.escalatedAt),
      category: r.category,
      area: r.area,
      hasImage: Boolean(r.imagePath),
      anonymous: !r.authorId,
      openFlags: flagsBy.get(r.id) ?? 0,
      ai: a
        ? {
            source: a.source,
            riskLevel: (a.riskLevel as RiskLevel) ?? "low",
            flagCount: flags.length,
            flagTypes: [...new Set(flags.map((x) => x.type))],
            suggestedCategory: a.suggestedCategorySlug && a.suggestedCategorySlug !== r.category.slug ? (catName.get(a.suggestedCategorySlug) ?? a.suggestedCategorySlug) : null,
            summary: a.summary,
            duplicates: r.duplicatesDismissedAt ? 0 : parseJson<DuplicateMatch[]>(a.duplicates, []).length,
          }
        : null,
    };
  });

  // Escalated first, then highest AI risk, then open flags, then oldest first (FIFO).
  if (f.view === "open" || f.view === "flagged") {
    items.sort(
      (x, y) =>
        Number(y.escalated) - Number(x.escalated) ||
        (RISK_RANK[y.ai?.riskLevel ?? "low"] ?? 0) - (RISK_RANK[x.ai?.riskLevel ?? "low"] ?? 0) ||
        y.openFlags - x.openFlags ||
        x.createdAt.localeCompare(y.createdAt),
    );
  } else {
    items.reverse(); // newest first when browsing history
  }
  return { items, total };
}

/* ------------------------------------------------------------------ */
/* Review screen (UC-05)                                               */
/* ------------------------------------------------------------------ */

export async function getReviewItem(id: string) {
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return null;
  const r = await db.report.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      description: true,
      publishedSummary: true,
      imagePath: true,
      status: true,
      alias: true,
      authorId: true,
      trackingCode: true,
      observedAt: true,
      optionalContact: true,
      pinLat: true,
      pinLng: true,
      rejectionReason: true,
      moderatorNote: true,
      isDemo: true,
      escalatedAt: true,
      duplicateOfId: true,
      duplicatesDismissedAt: true,
      publishedAt: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
      category: { select: { name: true, slug: true, colour: true, icon: true } },
      area: { select: { name: true, slug: true, latitude: true, longitude: true, radiusMeters: true } },
      analyses: { orderBy: { createdAt: "desc" }, take: 5 },
      referrals: { orderBy: { createdAt: "desc" }, select: { id: true, note: true, policeStatus: true, createdAt: true, referredBy: { select: { alias: true } } } },
    },
  });
  if (!r) return null;

  const [flags, audit, categories] = await Promise.all([
    db.flag.findMany({ where: { targetType: "REPORT", targetId: r.id }, orderBy: { createdAt: "desc" }, select: { id: true, reason: true, status: true, createdAt: true } }),
    db.auditLog.findMany({ where: { targetType: "REPORT", targetId: r.id }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, action: true, details: true, createdAt: true, actor: { select: { alias: true } } } }),
    db.category.findMany({ select: { slug: true, name: true } }),
  ]);
  const latest = r.analyses[0] ?? null;
  const rawDups = parseJson<DuplicateMatch[]>(latest?.duplicates, []);
  const dupRows = rawDups.length
    ? await db.report.findMany({ where: { id: { in: rawDups.map((d) => d.reportId) } }, select: { id: true, title: true, status: true, deletedAt: true, createdAt: true } })
    : [];
  const duplicates = rawDups.flatMap((d) => {
    const row = dupRows.find((x) => x.id === d.reportId);
    return row && !row.deletedAt ? [{ id: row.id, title: row.title, status: row.status, score: d.score, createdAt: row.createdAt.toISOString() }] : [];
  });

  return {
    report: {
      ...r,
      observedAt: r.observedAt?.toISOString() ?? null,
      escalatedAt: r.escalatedAt?.toISOString() ?? null,
      publishedAt: r.publishedAt?.toISOString() ?? null,
      deletedAt: r.deletedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      anonymous: !r.authorId,
    },
    analysis: latest
      ? {
          id: latest.id,
          source: latest.source,
          model: latest.model,
          suggestedCategorySlug: latest.suggestedCategorySlug,
          suggestedCategoryName: categories.find((c) => c.slug === latest.suggestedCategorySlug)?.name ?? null,
          confidence: latest.confidence,
          summary: latest.summary,
          riskLevel: latest.riskLevel as RiskLevel,
          flags: parseJson<ModerationFlag[]>(latest.riskFlags, []),
          fallbackReason: latest.fallbackReason,
          createdAt: latest.createdAt.toISOString(),
        }
      : null,
    analysisCount: r.analyses.length,
    duplicates: r.duplicatesDismissedAt ? [] : duplicates,
    duplicatesDismissed: Boolean(r.duplicatesDismissedAt),
    flags: flags.map((f) => ({ ...f, createdAt: f.createdAt.toISOString() })),
    audit: audit.map((a) => ({ id: a.id, action: a.action, actor: a.actor?.alias ?? "System / reporter", details: parseJson<Record<string, unknown>>(a.details, {}), createdAt: a.createdAt.toISOString() })),
    referrals: r.referrals.map((x) => ({ id: x.id, note: x.note, policeStatus: x.policeStatus, createdAt: x.createdAt.toISOString(), by: x.referredBy.alias })),
  };
}
export type ReviewItem = NonNullable<Awaited<ReturnType<typeof getReviewItem>>>;

/* ------------------------------------------------------------------ */
/* Dashboard metrics (FR-34)                                           */
/* ------------------------------------------------------------------ */

export async function getAdminStats() {
  await io(); // "this week" reads the clock
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const monthAgo = new Date(Date.now() - 30 * 86_400_000);
  const [pending, inReview, changes, escalated, publishedWeek, rejectedWeek, submittedWeek, openFlags, flaggedComments, pendingComments, openReferrals, byCat, byArea, cats, areas, highRisk] =
    await Promise.all([
      db.report.count({ where: { status: "PENDING", deletedAt: null } }),
      db.report.count({ where: { status: "IN_REVIEW", deletedAt: null } }),
      db.report.count({ where: { status: "CHANGES_REQUESTED", deletedAt: null } }),
      db.report.count({ where: { status: "IN_REVIEW", escalatedAt: { not: null }, deletedAt: null } }),
      db.auditLog.count({ where: { action: "REPORT_PUBLISHED", createdAt: { gte: weekAgo } } }),
      db.auditLog.count({ where: { action: "REPORT_REJECTED", createdAt: { gte: weekAgo } } }),
      db.report.count({ where: { createdAt: { gte: weekAgo } } }),
      db.flag.count({ where: { status: "OPEN" } }),
      db.flag.count({ where: { status: "OPEN", targetType: "COMMENT" } }),
      db.comment.count({ where: { status: "PENDING", deletedAt: null } }),
      db.referral.count({ where: { policeStatus: { not: "CLOSED" } } }),
      db.report.groupBy({ by: ["categoryId"], where: { createdAt: { gte: monthAgo }, deletedAt: null }, _count: { _all: true } }),
      db.report.groupBy({ by: ["areaId"], where: { createdAt: { gte: monthAgo }, deletedAt: null }, _count: { _all: true } }),
      db.category.findMany({ select: { id: true, name: true, colour: true } }),
      db.area.findMany({ select: { id: true, name: true, slug: true } }),
      db.report.count({ where: { status: { in: OPEN_STATUSES }, aiRiskLevel: "high", deletedAt: null } }),
    ]);
  return {
    pending,
    inReview,
    changes,
    escalated,
    highRisk,
    publishedWeek,
    rejectedWeek,
    submittedWeek,
    openFlags,
    flaggedComments,
    pendingComments,
    openReferrals,
    byCategory: byCat
      .map((g) => ({ name: cats.find((c) => c.id === g.categoryId)?.name ?? "Unknown", colour: cats.find((c) => c.id === g.categoryId)?.colour ?? "#64748b", count: g._count._all }))
      .sort((a, b) => b.count - a.count),
    byArea: byArea
      .map((g) => ({ name: areas.find((a) => a.id === g.areaId)?.name ?? "Unknown", slug: areas.find((a) => a.id === g.areaId)?.slug ?? "", count: g._count._all }))
      .sort((a, b) => b.count - a.count),
  };
}

/* ------------------------------------------------------------------ */
/* Flags and held comments                                             */
/* ------------------------------------------------------------------ */

export async function getModerationInbox() {
  const [flags, heldComments] = await Promise.all([
    db.flag.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "asc" }, take: 100, select: { id: true, targetType: true, targetId: true, reason: true, createdAt: true } }),
    db.comment.findMany({
      where: { status: "PENDING", deletedAt: null },
      orderBy: { createdAt: "asc" },
      take: 100,
      select: { id: true, body: true, alias: true, aiFlags: true, aiRiskLevel: true, createdAt: true, report: { select: { id: true, title: true } } },
    }),
  ]);
  const commentIds = flags.filter((f) => f.targetType === "COMMENT").map((f) => f.targetId);
  const reportIds = flags.filter((f) => f.targetType === "REPORT").map((f) => f.targetId);
  const [comments, reports] = await Promise.all([
    db.comment.findMany({ where: { id: { in: commentIds } }, select: { id: true, body: true, alias: true, status: true, deletedAt: true, report: { select: { id: true, title: true } } } }),
    db.report.findMany({ where: { id: { in: reportIds } }, select: { id: true, title: true, status: true, deletedAt: true } }),
  ]);
  return {
    flags: flags.map((f) => ({
      ...f,
      createdAt: f.createdAt.toISOString(),
      comment: f.targetType === "COMMENT" ? (comments.find((c) => c.id === f.targetId) ?? null) : null,
      report: f.targetType === "REPORT" ? (reports.find((r) => r.id === f.targetId) ?? null) : null,
    })),
    heldComments: heldComments.map((c) => ({ ...c, createdAt: c.createdAt.toISOString(), flags: parseJson<ModerationFlag[]>(c.aiFlags, []) })),
  };
}

/* ------------------------------------------------------------------ */
/* Audit log                                                           */
/* ------------------------------------------------------------------ */

export const AUDIT_PAGE_SIZE = 50;

export async function getAuditLog(opts: { page: number; action: string; targetType: string }) {
  const where: Prisma.AuditLogWhereInput = {};
  if (opts.action) where.action = opts.action;
  if (opts.targetType) where.targetType = opts.targetType;
  const [rows, total, actions] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (opts.page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      select: { id: true, action: true, targetType: true, targetId: true, details: true, createdAt: true, actor: { select: { alias: true, role: true } } },
    }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
  ]);
  return {
    total,
    actions: actions.map((a) => a.action),
    rows: rows.map((r) => ({
      id: r.id,
      action: r.action,
      targetType: r.targetType,
      targetId: r.targetId,
      details: parseJson<Record<string, unknown>>(r.details, {}),
      createdAt: r.createdAt.toISOString(),
      actor: r.actor ? `${r.actor.alias} (${r.actor.role.toLowerCase()})` : "Anonymous / system",
    })),
  };
}
