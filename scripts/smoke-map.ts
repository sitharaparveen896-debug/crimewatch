// Safety map / area pages smoke test (Phase 5).
//   npx tsx scripts/smoke-map.ts [baseUrl]
// Requires a running server and the seeded database. Cleans up what it creates.
import { PrismaClient } from "@prisma/client";

const BASE = process.argv[2] ?? "http://localhost:3000";
const db = new PrismaClient();
let failures = 0;
const check = (name: string, cond: boolean, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!cond) failures++;
};

interface Cat { slug: string; name: string; count: number }
interface Area { id: string; slug: string; name: string; lat: number; lng: number; level: string; score: number; count: number; activeAlerts: number; topCategories: Cat[]; categoryCounts: Cat[] }
interface AreasBody { filters: { windowDays: number; category: string }; thresholds: { moderate: number; high: number; critical: number }; areas: Area[]; disclaimer: string }
interface AreaBody { filters: { windowDays: number }; area: Area; alerts: { title: string }[]; safetyInstructions: { tip: string }[] }

async function get<T>(path: string) {
  const r = await fetch(BASE + path, { redirect: "manual" });
  const text = await r.text();
  let body = null as unknown as T;
  try { body = JSON.parse(text); } catch { /* html */ }
  return { status: r.status, body, text };
}

const LEVELS = ["LOW", "MODERATE", "HIGH", "CRITICAL"];
const SMOKE = "[smoke-map]";

/** Expected score per area straight from the DB (reviewed only, weighted). */
async function expected(windowDays: number, categorySlug?: string) {
  const since = new Date(Date.now() - windowDays * 86_400_000);
  const rows = await db.report.findMany({
    where: { status: { in: ["PUBLISHED", "REFERRED"] }, deletedAt: null, publishedAt: { gte: since }, ...(categorySlug ? { category: { slug: categorySlug } } : {}) },
    select: { area: { select: { slug: true } }, category: { select: { severityWeight: true } } },
  });
  const m = new Map<string, { count: number; score: number }>();
  for (const r of rows) {
    const e = m.get(r.area.slug) ?? { count: 0, score: 0 };
    e.count++;
    e.score += r.category.severityWeight;
    m.set(r.area.slug, e);
  }
  return m;
}

async function main() {
  /* ---- /api/areas ---- */
  const all = await get<AreasBody>("/api/areas");
  check("GET /api/areas -> 200", all.status === 200);
  const activeAreas = await db.area.count({ where: { isActive: true } });
  check("one entry per active area", all.body.areas.length === activeAreas, `${all.body.areas.length}/${activeAreas}`);
  check("default window is 30 days", all.body.filters.windowDays === 30);
  check("every level is a known concern level", all.body.areas.every((a) => LEVELS.includes(a.level)));
  check("response carries the not-official-data disclaimer", /not official crime data/i.test(all.body.disclaimer));

  const exp30 = await expected(30);
  const mismatched = all.body.areas.filter((a) => {
    const e = exp30.get(a.slug) ?? { count: 0, score: 0 };
    return e.count !== a.count || Math.abs(e.score - a.score) > 0.05;
  });
  check("counts and scores match reviewed reports in the DB", mismatched.length === 0, mismatched.map((a) => a.slug).join(","));
  const t = all.body.thresholds;
  const levelFor = (s: number) => (s >= t.critical ? "CRITICAL" : s >= t.high ? "HIGH" : s >= t.moderate ? "MODERATE" : "LOW");
  check("level follows the documented thresholds", all.body.areas.every((a) => a.level === levelFor(a.score)));

  /* ---- privacy: only area centres, no identities ---- */
  const json = JSON.stringify(all.body);
  const leaked = json.match(/approxLat|approxLng|authorId|userId|email|optionalContact|trackingCode|alias/);
  check("areas JSON exposes no report coordinates or identities", !leaked, leaked?.[0] ?? "");
  const centres = await db.area.findMany({ select: { slug: true, latitude: true, longitude: true } });
  check("every coordinate is the configured area centre", all.body.areas.every((a) => centres.some((c) => c.slug === a.slug && c.latitude === a.lat && c.longitude === a.lng)));

  /* ---- filters ---- */
  const w7 = await get<AreasBody>("/api/areas?window=7");
  const exp7 = await expected(7);
  check("window=7 counts only last 7 days", w7.body.filters.windowDays === 7 && w7.body.areas.every((a) => (exp7.get(a.slug)?.count ?? 0) === a.count));
  const bad = await get<AreasBody>("/api/areas?window=999&category=%3Cscript%3E");
  check("invalid window/category fall back to defaults", bad.status === 200 && bad.body.filters.windowDays === 30 && bad.body.filters.category === "");
  const cyber = await get<AreasBody>("/api/areas?window=90&category=cybercrime");
  const expCyber = await expected(90, "cybercrime");
  check(
    "category filter counts only that category",
    cyber.body.filters.category === "cybercrime" && cyber.body.areas.every((a) => (expCyber.get(a.slug)?.count ?? 0) === a.count && a.categoryCounts.every((c) => c.slug === "cybercrime")),
  );

  /* ---- AC-06: only reviewed reports change the level ---- */
  const target = all.body.areas.find((a) => a.level === "LOW" && a.count === 0) ?? all.body.areas[0];
  const area = await db.area.findUniqueOrThrow({ where: { slug: target.slug } });
  const heavy = await db.category.findFirstOrThrow({ where: { slug: "drug-trafficking" } });
  const now = new Date();
  const created: string[] = [];
  const mk = async (status: string, publishedAt: Date | null) => {
    const r = await db.report.create({
      data: {
        title: `${SMOKE} ${status}`, description: `${SMOKE} generic test report for concern aggregation checks.`, status, publishedAt,
        alias: "Anonymous citizen", categoryId: heavy.id, areaId: area.id, approxLat: area.latitude, approxLng: area.longitude,
        trackingCode: `CW-SMKM-${status.slice(0, 4)}${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      },
    });
    created.push(r.id);
    return r;
  };
  try {
    for (const s of ["PENDING", "IN_REVIEW", "REJECTED", "CHANGES_REQUESTED", "PENDING", "REJECTED"]) await mk(s, null);
    const afterUnreviewed = (await get<AreaBody>(`/api/areas/${target.slug}`)).body.area;
    check("pending/rejected reports never change an area's level (AC-06)", afterUnreviewed.count === target.count && afterUnreviewed.level === target.level, `${afterUnreviewed.count} ${afterUnreviewed.level}`);

    for (let i = 0; i < 4; i++) await mk("PUBLISHED", now);
    const afterPublished = (await get<AreaBody>(`/api/areas/${target.slug}`)).body.area;
    check("publishing reviewed reports raises the level", afterPublished.count === target.count + 4 && afterPublished.level === levelFor(target.score + 4 * heavy.severityWeight), `${afterPublished.count} ${afterPublished.level}`);

    const old = await mk("REFERRED", new Date(Date.now() - 45 * 86_400_000));
    const in30 = (await get<AreaBody>(`/api/areas/${target.slug}?window=30`)).body.area;
    const in90 = (await get<AreaBody>(`/api/areas/${target.slug}?window=90`)).body.area;
    check("reports older than the window drop out", in30.count === target.count + 4 && in90.count >= in30.count + 1, `30d=${in30.count} 90d=${in90.count}`);
    await db.report.update({ where: { id: old.id }, data: { deletedAt: new Date() } });
    const afterDelete = (await get<AreaBody>(`/api/areas/${target.slug}?window=90`)).body.area;
    check("soft-deleted reports no longer count", afterDelete.count === in90.count - 1);

    const mapList = await get<string>(`/map?view=list`);
    check("list view shows the same level as the API (FR-28)", mapList.status === 200 && new RegExp(`${afterPublished.name}[\\s\\S]{0,400}?${afterPublished.level === "LOW" ? "Low" : afterPublished.level.charAt(0) + afterPublished.level.slice(1).toLowerCase()}(<!-- -->)?\\s*concern`).test(mapList.text));
  } finally {
    await db.report.deleteMany({ where: { id: { in: created } } });
  }
  const restored = (await get<AreaBody>(`/api/areas/${target.slug}`)).body.area;
  check("cleanup restores the original level", restored.count === target.count && restored.level === target.level);

  /* ---- /api/areas/[id] ---- */
  const byId = await get<AreaBody>(`/api/areas/${area.id}`);
  check("GET /api/areas/<id> works by id", byId.status === 200 && byId.body.area.slug === area.slug);
  const mg = await get<AreaBody>("/api/areas/mg-road");
  check("area detail includes active alerts and safety instructions", mg.body.alerts.length >= 1 && mg.body.safetyInstructions.every((s) => s.tip.length > 10), `alerts=${mg.body.alerts.length}`);
  check("unknown area -> 404", (await get("/api/areas/not-a-place")).status === 404);
  check("malformed area id -> 404", (await get("/api/areas/..%2F..%2Fetc")).status === 404);

  /* ---- pages ---- */
  const map = await get<string>("/map");
  check("/map renders with disclaimer", map.status === 200 && /Safety map/.test(map.text) && /not official crime data/i.test(map.text));
  check("/map has period and category filters", /name="window"/.test(map.text) && /name="category"/.test(map.text));
  const list = await get<string>("/map?view=list&window=90");
  check("/map?view=list renders every area server-side", centres.every((c) => list.text.includes(`/areas/${c.slug}?window=90`)));
  const ap = await get<string>("/areas/kaloor");
  check("/areas/kaloor renders overview", ap.status === 200 && /Kaloor/.test(ap.text) && /What people reported/.test(ap.text) && /Safety instructions/.test(ap.text));
  check("area page links to the area feed", ap.text.includes('href="/?area=kaloor"'));
  const nf = await get<string>("/areas/not-a-place");
  check("/areas/unknown -> 404 page", nf.status === 404 || /Page not found/.test(nf.text), `status=${nf.status}`);

  console.log(failures === 0 ? "\nAll checks passed" : `\n${failures} check(s) failed`);
  await db.$disconnect();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
