import "server-only";
import type { Prisma } from "@prisma/client";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { CONCERN_LEVELS, FEED_PAGE_SIZE, PUBLIC_STATUSES, REACTION_TYPES, type ConcernLevel, type ReactionType } from "@/lib/constants";
import { getAreaConcerns } from "@/lib/concern";
import { search, searchTerms, type SearchField } from "@/lib/search";
import { translationsOf } from "@/lib/i18n/server";

/* ---------- Filters (mirrored in the URL query string, FR-22) ---------- */

export const DATE_RANGES = { "7": 7, "30": 30, "90": 90 } as const;
export type DateRange = keyof typeof DATE_RANGES | "all";
export type FeedSort = "relevance" | "newest" | "reacted";

export interface FeedFilters {
  q: string;
  category: string; // category slug, "" = all
  area: string; // area slug, "" = all
  concern: ConcernLevel | "";
  range: DateRange;
  sort: FeedSort;
  page: number;
}

type RawParams = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function parseFeedFilters(sp: RawParams): FeedFilters {
  const concern = first(sp.concern).toUpperCase();
  const range = first(sp.range);
  const page = Number.parseInt(first(sp.page), 10);
  const q = first(sp.q).slice(0, 100);
  const sort = first(sp.sort);
  return {
    q,
    category: first(sp.category).slice(0, 60),
    area: first(sp.area).slice(0, 60),
    concern: (CONCERN_LEVELS as readonly string[]).includes(concern) ? (concern as ConcernLevel) : "",
    range: range in DATE_RANGES ? (range as DateRange) : "all",
    sort: sort === "reacted" ? "reacted" : q && sort !== "newest" ? "relevance" : "newest",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 50) : 1,
  };
}

export function hasActiveFilters(f: FeedFilters) {
  return Boolean(f.q || f.category || f.area || f.concern || f.range !== "all");
}

export function filtersToQuery(f: Partial<FeedFilters>): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.category) p.set("category", f.category);
  if (f.area) p.set("area", f.area);
  if (f.concern) p.set("concern", f.concern.toLowerCase());
  if (f.range && f.range !== "all") p.set("range", f.range);
  if (f.sort === "reacted" || (f.sort === "newest" && f.q)) p.set("sort", f.sort);
  if (f.page && f.page > 1) p.set("page", String(f.page));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/* ---------- Public post shape (never includes author ids, emails or contact) ---------- */

const cardSelect = {
  id: true,
  title: true,
  publishedSummary: true,
  description: true,
  imagePath: true,
  alias: true,
  isDemo: true,
  status: true,
  publishedAt: true,
  observedAt: true,
  category: { select: { name: true, slug: true, colour: true, icon: true } },
  area: { select: { name: true, slug: true } },
  _count: { select: { comments: { where: { status: "VISIBLE", deletedAt: null } }, reactions: true } },
} satisfies Prisma.ReportSelect;

type CardRow = Prisma.ReportGetPayload<{ select: typeof cardSelect }>;

export type ReactionCounts = Record<ReactionType, number>;

export interface PostCard {
  id: string;
  title: string;
  summary: string;
  imagePath: string | null;
  alias: string;
  isDemo: boolean;
  publishedAt: string;
  category: { name: string; slug: string; colour: string; icon: string };
  area: { name: string; slug: string };
  commentCount: number;
  reactionCount: number;
  reactions: ReactionCounts;
  myReaction: ReactionType | null;
}

function emptyCounts(): ReactionCounts {
  return Object.fromEntries(REACTION_TYPES.map((t) => [t, 0])) as ReactionCounts;
}

async function reactionSummary(reportIds: string[], userId: string | null) {
  const [groups, mine] = await Promise.all([
    db.reaction.groupBy({ by: ["reportId", "type"], where: { reportId: { in: reportIds } }, _count: { _all: true } }),
    userId ? db.reaction.findMany({ where: { reportId: { in: reportIds }, userId }, select: { reportId: true, type: true } }) : [],
  ]);
  const counts = new Map<string, ReactionCounts>();
  for (const g of groups) {
    const c = counts.get(g.reportId) ?? emptyCounts();
    if ((REACTION_TYPES as readonly string[]).includes(g.type)) c[g.type as ReactionType] = g._count._all;
    counts.set(g.reportId, c);
  }
  const mineMap = new Map(mine.map((m) => [m.reportId, m.type as ReactionType]));
  return { counts, mineMap };
}

function toCard(r: CardRow, counts: Map<string, ReactionCounts>, mine: Map<string, ReactionType>): PostCard {
  return {
    id: r.id,
    title: r.title,
    summary: r.publishedSummary ?? r.description.slice(0, 280),
    imagePath: r.imagePath,
    alias: r.alias,
    isDemo: r.isDemo,
    publishedAt: (r.publishedAt ?? new Date()).toISOString(),
    category: r.category,
    area: r.area,
    commentCount: r._count.comments,
    reactionCount: r._count.reactions,
    reactions: counts.get(r.id) ?? emptyCounts(),
    myReaction: mine.get(r.id) ?? null,
  };
}

/** Base filter every public query uses: reviewed and not deleted (Section 9). */
export const publicReportWhere = { status: { in: PUBLIC_STATUSES }, deletedAt: null } satisfies Prisma.ReportWhereInput;

type Indexed = { title: string; publishedSummary: string | null; description: string; category: { name: string }; area: { name: string } };

const isEnglish = (q: string) => !/[^\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}]/u.test(q);

/** What a post is searched by. Translations are added when the search is in an Indian script. */
function fieldsOf(r: Indexed, english: boolean): SearchField[] {
  const text = (s: string) => (english ? s : `${s} ${translationsOf(s)}`);
  return [
    { text: text(r.title), weight: 4 },
    { text: text(r.category.name), weight: 3 },
    { text: text(r.area.name), weight: 3 },
    { text: text(r.publishedSummary ?? ""), weight: 2 },
    { text: text(r.description), weight: 1 },
  ];
}

/** Newest posts a search looks through; enough for years of reports in one city. */
const SEARCH_LIMIT = 2000;

/** Areas named in a search, so a place without posts still leads somewhere. */
export async function getMatchingAreas(q: string) {
  const terms = searchTerms(q).filter((t) => t.length > 2);
  if (!terms.length) return [];
  const areas = await db.area.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { slug: true, name: true } });
  return findByName(q, areas).slice(0, 6);
}

function findByName<T extends { name: string }>(q: string, list: T[]): T[] {
  const english = isEnglish(q);
  return search(q, list.map((item) => ({ item, fields: [{ text: english ? item.name : `${item.name} ${translationsOf(item.name)}`, weight: 1 }] }))).hits.map((h) => h.item);
}

export interface Suggestions {
  items: { kind: "post" | "area" | "category"; title: string; note: string; href: string }[];
  corrected: string | null;
}

/** Areas, topics and posts for the list under the search field. */
export async function getSuggestions(q: string): Promise<Suggestions> {
  if (q.length < 2) return { items: [], corrected: null };
  const [options, rows] = await Promise.all([
    getFilterOptions(),
    db.report.findMany({
      where: publicReportWhere,
      orderBy: { publishedAt: "desc" },
      take: SEARCH_LIMIT,
      select: { id: true, title: true, publishedSummary: true, description: true, category: { select: { name: true } }, area: { select: { name: true } } },
    }),
  ]);
  const english = isEnglish(q);
  const found = search(q, rows.map((item) => ({ item, fields: fieldsOf(item, english) })));
  return {
    items: [
      ...findByName(q, options.areas).slice(0, 2).map((a) => ({ kind: "area" as const, title: a.name, note: "Area", href: `/areas/${a.slug}` })),
      ...findByName(q, options.categories).slice(0, 2).map((c) => ({ kind: "category" as const, title: c.name, note: "Category", href: `/?category=${c.slug}` })),
      ...found.hits.slice(0, 5).map(({ item }) => ({ kind: "post" as const, title: item.title, note: item.area.name, href: `/posts/${item.id}` })),
    ],
    corrected: found.corrected,
  };
}

export async function getFeed(f: FeedFilters, userId: string | null) {
  await io(); // date-range filter reads the current time
  const and: Prisma.ReportWhereInput[] = [];
  if (f.category) and.push({ category: { slug: f.category } });
  if (f.area) and.push({ area: { slug: f.area } });
  if (f.range !== "all") and.push({ publishedAt: { gte: new Date(Date.now() - DATE_RANGES[f.range] * 86_400_000) } });
  if (f.concern) {
    const { areas } = await getAreaConcerns();
    const ids = [...areas.values()].filter((a) => a.level === f.concern).map((a) => a.areaId);
    and.push({ areaId: { in: ids } });
  }
  const where: Prisma.ReportWhereInput = { ...publicReportWhere, AND: and };
  const take = f.page * FEED_PAGE_SIZE;
  const orderBy: Prisma.ReportOrderByWithRelationInput[] =
    f.sort === "reacted" ? [{ reactions: { _count: "desc" } }, { publishedAt: "desc" }] : [{ publishedAt: "desc" }, { id: "desc" }];

  let rows: CardRow[];
  let total: number;
  let partial = false;
  let corrected: string | null = null;
  if (f.q) {
    const all = await db.report.findMany({ where, orderBy, take: SEARCH_LIMIT, select: cardSelect });
    const english = isEnglish(f.q);
    const found = search(f.q, all.map((item) => ({ item, fields: fieldsOf(item, english) })));
    ({ partial, corrected } = found);
    const hits = new Set(found.hits.map((h) => h.item));
    total = hits.size;
    // "Best match" keeps the ranking; the other orders come from the database.
    rows = (f.sort === "relevance" ? [...hits] : all.filter((r) => hits.has(r))).slice(0, take);
  } else {
    total = await db.report.count({ where });
    rows = total ? await db.report.findMany({ where, orderBy, take, select: cardSelect }) : [];
  }
  const { counts, mineMap } = await reactionSummary(rows.map((r) => r.id), userId);
  return { posts: rows.map((r) => toCard(r, counts, mineMap)), total, hasMore: total > take, partial, corrected };
}
export async function getPublicPost(id: string, userId: string | null) {
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return null;
  const row = await db.report.findFirst({
    where: { id, ...publicReportWhere },
    select: {
      ...cardSelect,
      area: { select: { id: true, name: true, slug: true, latitude: true, longitude: true, radiusMeters: true } },
      category: { select: { id: true, name: true, slug: true, colour: true, icon: true, safetyTip: true } },
    },
  });
  if (!row) return null;
  const { counts, mineMap } = await reactionSummary([row.id], userId);
  const card = toCard(row as unknown as CardRow, counts, mineMap);
  return {
    ...card,
    description: row.description,
    observedAt: row.observedAt?.toISOString() ?? null,
    areaGeo: { name: row.area.name, slug: row.area.slug, lat: row.area.latitude, lng: row.area.longitude, radius: row.area.radiusMeters },
    categoryTip: row.category.safetyTip,
    categoryId: row.category.id,
  };
}
export type PublicPost = NonNullable<Awaited<ReturnType<typeof getPublicPost>>>;

export async function getVisibleComments(reportId: string) {
  return db.comment.findMany({
    where: { reportId, status: "VISIBLE", deletedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, alias: true, body: true, createdAt: true },
    take: 200,
  });
}

export async function getFilterOptions() {
  const [categories, areas] = await Promise.all([
    db.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { slug: true, name: true, colour: true } }),
    db.area.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
  ]);
  return { categories, areas };
}
