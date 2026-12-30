// Safety score checks. Test databases only: npx tsx scripts/smoke-safety.ts http://localhost:3000
import { PrismaClient } from "@prisma/client";
import { DEFAULT_CONCERN_THRESHOLDS as T, concernLevelForScore } from "@/lib/constants";
import { alertPoints, bandOf, freshness, hourInKochi, scoreFor, usualTime } from "@/lib/safety-score";

const BASE = process.argv[2] ?? "http://localhost:3000";
const db = new PrismaClient();
let failed = 0;
function check(name: string, ok: unknown, info: unknown = "") {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? `  (${String(info)})` : ""}`);
}
const html = async (path: string) => (await fetch(BASE + path)).text();
const listed = async (slug: string) => {
  const tag = (await html("/safety")).match(new RegExp(`<a[^>]*data-area="${slug}"[^>]*>`))?.[0];
  return Number(tag?.match(/data-score="(\d+)"/)?.[1] ?? NaN);
};

async function main() {
  // The calculation
  const steps = Array.from({ length: 400 }, (_, i) => i / 10).map((p) => [p, scoreFor(p, T)] as const);
  check("no points give 100", scoreFor(0, T) === 100);
  check("always a whole number from 0 to 100", steps.every(([, s]) => Number.isInteger(s) && s >= 0 && s <= 100));
  check("more points never give a better score", steps.every(([, s], i) => i === 0 || s <= steps[i - 1]![1]));
  const wanted = { LOW: "LOW", MODERATE: "MEDIUM", HIGH: "HIGH", CRITICAL: "HIGH" } as const;
  const wrong = steps.filter(([p, s]) => bandOf(s) !== wanted[concernLevelForScore(p, T)] && Math.abs(p - T.moderate) > 0.15);
  check("colours agree with the concern levels", wrong.length === 0, wrong.slice(0, 3).join(" "));
  check("colour limits", bandOf(100) === "LOW" && bandOf(70) === "LOW" && bandOf(69) === "MEDIUM" && bandOf(40) === "MEDIUM" && bandOf(39) === "HIGH" && bandOf(0) === "HIGH");
  check("reports fade after 30 days and end at 90", freshness(0) === 1 && freshness(30) === 1 && freshness(60) === 0.5 && freshness(90) === 0 && freshness(200) === 0);
  check("warnings lower the score, advisories do not", alertPoints(["INFO"]) === 0 && alertPoints(["WARNING", "CRITICAL"]) === 4);
  check("time of day is Kochi time", hourInKochi(new Date("2026-12-30T16:30:00Z")) === 22);
  const night = new Date("2026-12-30T16:30:00Z");
  check("usual time needs two reports that agree", usualTime([night, night, null])?.includes("at night") && usualTime([night, null]) === null && usualTime([]) === null);

  // The pages
  const area = await db.area.findUniqueOrThrow({ where: { slug: "panampilly-nagar" } });
  const heavy = await db.category.findUniqueOrThrow({ where: { slug: "human-trafficking" } });
  const made: string[] = [];
  const add = async (status: string, daysAgo: number) => {
    const r = await db.report.create({
      data: { title: "Safety score check", description: "Test report for the safety score.", publishedSummary: "A concern was reported.", status, categoryId: heavy.id, areaId: area.id, alias: "Test", trackingCode: `SCORE-${Date.now()}-${made.length}`, publishedAt: new Date(Date.now() - daysAgo * 86_400_000) },
    });
    made.push(r.id);
    return r.id;
  };
  try {
    const start = await listed(area.slug);
    check("every active area is listed", ((await html("/safety")).match(/data-area="/g) ?? []).length === (await db.area.count({ where: { isActive: true } })));
    await add("PENDING", 0);
    await add("REJECTED", 0);
    check("unchecked and rejected reports change nothing", (await listed(area.slug)) === start, start);
    await add("PUBLISHED", 100);
    check("a report older than 90 days changes nothing", (await listed(area.slug)) === start);
    await add("PUBLISHED", 75);
    const old = await listed(area.slug);
    const fresh = await add("PUBLISHED", 0);
    const now = await listed(area.slug);
    check("a new checked report lowers the score at once", old < start && now < old && start - old < old - now, `${start} > ${old} > ${now}`);
    const page = await html(`/areas/${area.slug}`);
    check("the area page shows the same score", page.includes(`data-score="${now}"`));
    check("with risk level, threats and precautions", page.includes(`data-band="${bandOf(now)}"`) && page.includes("Common threats") && page.includes(heavy.name) && page.includes("Be wary of job offers"));
    const alert = await db.alert.create({ data: { title: "Score check warning", body: "Test", severity: "CRITICAL", areaId: area.id, expiresAt: new Date(Date.now() + 3_600_000), createdById: (await db.user.findFirstOrThrow({ where: { role: "ADMIN" } })).id } });
    check("an active warning lowers the score", (await listed(area.slug)) < now);
    await db.alert.delete({ where: { id: alert.id } });
    await db.report.update({ where: { id: fresh }, data: { status: "IN_REVIEW" } });
    check("taking a report down raises the score again", (await listed(area.slug)) === old);
    check("the map list shows the score", (await html("/map?view=list")).includes("Safety score"));
  } finally {
    await db.report.deleteMany({ where: { id: { in: made } } });
  }
  await db.$disconnect();
  console.log(failed ? `${failed} check(s) FAILED` : "All checks passed");
  process.exit(failed ? 1 : 0);
}
void main();
