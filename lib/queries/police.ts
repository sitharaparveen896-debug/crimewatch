import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

/**
 * Police viewer data (FR-35, UC-07, AC-09). Only reports that have a
 * Referral are reachable. Reporter identity is never selected: no author,
 * alias, optional contact, tracking code or AI internals leave this module.
 */
const reportSelect = {
  id: true,
  title: true,
  publishedSummary: true,
  description: true,
  imagePath: true,
  status: true,
  observedAt: true,
  publishedAt: true,
  createdAt: true,
  pinLat: true,
  pinLng: true,
  category: { select: { name: true, slug: true, colour: true, icon: true } },
  area: { select: { name: true, slug: true, latitude: true, longitude: true, radiusMeters: true } },
} as const;

export const POLICE_FILTERS = ["open", "RECEIVED", "UNDER_REVIEW", "CLOSED", "all"] as const;
export type PoliceFilter = (typeof POLICE_FILTERS)[number];

export async function listReferrals(filter: PoliceFilter = "open") {
  const where =
    filter === "all" ? {} : filter === "open" ? { policeStatus: { not: "CLOSED" } } : { policeStatus: filter };
  const rows = await db.referral.findMany({
    where: { ...where, report: { deletedAt: null } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      note: true,
      policeStatus: true,
      policeNote: true,
      createdAt: true,
      updatedAt: true,
      report: { select: reportSelect },
    },
  });
  return rows.map(serialise);
}

/**
 * Context for the police list: how many reports moderators have yet to review
 * (a number only, never their content) and recent posts that are already public.
 */
export async function getPoliceOverview() {
  const [awaitingReview, published] = await Promise.all([
    db.report.count({ where: { status: { in: ["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"] }, deletedAt: null } }),
    db.report.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      orderBy: { publishedAt: "desc" },
      take: 10,
      select: { id: true, title: true, publishedSummary: true, publishedAt: true, category: { select: { name: true, colour: true, icon: true } }, area: { select: { name: true } } },
    }),
  ]);
  return { awaitingReview, published };
}

export async function getReferral(id: string) {
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return null;
  const row = await db.referral.findFirst({
    where: { id, report: { deletedAt: null } },
    select: { id: true, note: true, policeStatus: true, policeNote: true, createdAt: true, updatedAt: true, report: { select: reportSelect } },
  });
  if (!row) return null;
  const alerts = await db.alert.findMany({
    where: { area: { slug: row.report.area.slug }, expiresAt: { gt: new Date() }, startsAt: { lte: new Date() } },
    select: { id: true, title: true, severity: true, expiresAt: true },
    take: 5,
  });
  return { ...serialise(row), areaAlerts: alerts.map((a) => ({ ...a, expiresAt: a.expiresAt.toISOString() })) };
}

type Row = Prisma.ReferralGetPayload<{ select: { id: true; note: true; policeStatus: true; policeNote: true; createdAt: true; updatedAt: true; report: { select: typeof reportSelect } } }>;

function serialise(r: Row) {
  return {
    id: r.id,
    note: r.note,
    policeStatus: r.policeStatus,
    policeNote: r.policeNote,
    referredAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    report: {
      ...r.report,
      observedAt: r.report.observedAt?.toISOString() ?? null,
      publishedAt: r.report.publishedAt?.toISOString() ?? null,
      createdAt: r.report.createdAt.toISOString(),
    },
  };
}
export type PoliceReferral = ReturnType<typeof serialise>;
