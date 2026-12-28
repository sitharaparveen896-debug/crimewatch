// Feed / post / comments / reactions / flags smoke test.
//   npx tsx scripts/smoke-feed.ts [baseUrl]
// Requires a running server and the seeded database. Cleans up what it creates.
import { PrismaClient } from "@prisma/client";

const BASE = process.argv[2] ?? "http://localhost:3000";
const db = new PrismaClient();
let failures = 0;
const check = (name: string, cond: boolean, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!cond) failures++;
};

interface FeedPost { id: string; title: string; publishedAt: string; reactionCount: number; category: { slug: string }; area: { slug: string } }
// Union of the JSON shapes the tested endpoints return; each check reads only its own fields.
interface Body {
  total: number; hasMore: boolean; posts: FeedPost[]; filters: { concern: string };
  mine: string | null; counts: Record<string, number>;
  held: boolean; comment: { alias: string; status: string };
  fieldErrors?: Record<string, string[]>;
}
interface Res { status: number; body: Body; text: string; setCookie: string }
async function req(path: string, opts: { cookie?: string; method?: string; json?: unknown } = {}): Promise<Res> {
  const r = await fetch(BASE + path, {
    method: opts.method ?? "GET",
    redirect: "manual",
    headers: { ...(opts.cookie ? { cookie: opts.cookie } : {}), ...(opts.json !== undefined ? { "content-type": "application/json" } : {}) },
    body: opts.json !== undefined ? JSON.stringify(opts.json) : undefined,
  });
  const text = await r.text();
  let body = null as unknown as Body;
  try { body = JSON.parse(text); } catch { /* html */ }
  return { status: r.status, body, text, setCookie: r.headers.get("set-cookie") ?? "" };
}
async function login(email: string, password: string) {
  const r = await req("/api/auth/login", { method: "POST", json: { email, password } });
  return `cwk_session=${r.setCookie.match(/cwk_session=([^;]*)/)?.[1]}`;
}

const SMOKE = "[smoke-test]";
async function main() {
  const pending = await db.report.findMany({ where: { status: "PENDING" }, select: { id: true, title: true } });
  const rejected = await db.report.findFirst({ where: { status: "REJECTED" }, select: { id: true } });
  const hiddenComment = await db.comment.findFirst({ where: { status: "HIDDEN" }, select: { id: true, body: true, reportId: true } });

  /* ---- Feed API ---- */
  const all = await req("/api/reports");
  check("GET /api/reports -> 200, 20 public posts total", all.status === 200 && all.body.total === 20, `total=${all.body?.total}`);
  check("page 1 has 12 posts and hasMore", all.body.posts.length === 12 && all.body.hasMore === true);
  const p2 = await req("/api/reports?page=2");
  check("page=2 returns 20 cumulative and hasMore=false", p2.body.posts.length === 20 && p2.body.hasMore === false);
  const leaked = JSON.stringify(p2.body).match(/authorId|email|optionalContact|passwordHash|trackingCode|aiRiskLevel/);
  check("feed JSON exposes no identity/internal fields", !leaked, leaked?.[0] ?? "");
  const dates = all.body.posts.map((p) => Date.parse(p.publishedAt));
  check("default sort newest-first", dates.every((d: number, i: number) => i === 0 || dates[i - 1] >= d));

  const ids = new Set(p2.body.posts.map((p) => p.id));
  check("no pending or rejected report in feed", pending.every((p) => !ids.has(p.id)) && !ids.has(rejected!.id));
  const pendingSearch = await req(`/api/reports?q=${encodeURIComponent("private bus stand")}`);
  check("search cannot surface pending report text", pendingSearch.status === 200 && pendingSearch.body.posts.every((p) => !pending.some((x) => x.id === p.id)) && !/private bus stand/i.test(JSON.stringify(pendingSearch.body.posts)), `total=${pendingSearch.body.total}`);

  const cyber = await req("/api/reports?category=cybercrime");
  check("category filter", cyber.body.total === 3 && cyber.body.posts.every((p) => p.category.slug === "cybercrime"), `total=${cyber.body.total}`);
  const mg = await req("/api/reports?area=mg-road");
  check("area filter", mg.body.total === 3 && mg.body.posts.every((p) => p.area.slug === "mg-road"), `total=${mg.body.total}`);
  const combo = await req("/api/reports?area=mg-road&category=theft-robbery&q=phone");
  check("keyword + category + area combine", combo.body.total === 1 && combo.body.posts[0].title.includes("phone snatching"), `total=${combo.body.total}`);
  const week = await req("/api/reports?range=7");
  const weekAgo = Date.now() - 7 * 86_400_000;
  check("range=7 only last 7 days", week.body.total > 0 && week.body.posts.every((p) => Date.parse(p.publishedAt) >= weekAgo), `total=${week.body.total}`);
  const q = await req("/api/reports?q=OTP");
  check("keyword search (case-insensitive)", q.body.total >= 1 && q.body.posts.some((p) => /otp/i.test(p.title)), `total=${q.body.total}`);
  const reacted = await req("/api/reports?sort=reacted&page=2");
  const rc = reacted.body.posts.map((p) => p.reactionCount);
  check("sort=reacted orders by reaction count", rc.every((c: number, i: number) => i === 0 || rc[i - 1] >= c), rc.slice(0, 6).join(","));
  const levels = await req("/api/reports?concern=moderate");
  check("concern-level filter returns posts only from Moderate areas", levels.status === 200 && levels.body.filters.concern === "MODERATE", `total=${levels.body.total}`);
  const none = await req("/api/reports?q=zzzznotfound");
  check("no-match search -> empty list", none.body.total === 0 && none.body.posts.length === 0);

  /* ---- Feed pages (HTML) ---- */
  const home = await req("/");
  check("GET / -> 200 with feed heading + disclaimer + alert", home.status === 200 && home.text.includes("Community awareness feed") && home.text.includes("not verified facts") && home.text.includes("Active safety alerts"));
  check("expired alert not shown on home", !home.text.includes("Festival traffic diversions"));
  const empty = await req("/?q=zzzznotfound");
  check("empty state with Clear filters", empty.text.includes("No posts match these filters") && empty.text.includes("Clear filters"));
  const filtered = await req("/?category=cybercrime&area=kakkanad");
  check("filters reflected in page (URL-driven)", filtered.text.includes("Search results") && filtered.text.includes("OTP scam calls"));

  /* ---- Post detail ---- */
  const first = all.body.posts[0];
  const detail = await req(`/posts/${first.id}`);
  check("post detail page -> 200 with title, tip, comments", detail.status === 200 && detail.text.includes(first.title.replace(/&/g, "&amp;")) && detail.text.includes("Safety tip") && detail.text.includes("Comments ("));
  check("post detail shows Demo content label", detail.text.includes("Demo content"));
  const pendPage = await req(`/posts/${pending[0].id}`);
  check("pending report page -> not found", pendPage.text.includes("Page not found"), String(pendPage.status));
  const pendApi = await req(`/api/reports/${pending[0].id}`);
  check("pending report API -> 404", pendApi.status === 404);
  const hiddenPostComments = await req(`/api/reports/${hiddenComment!.reportId}/comments`);
  check("hidden comment not listed", !JSON.stringify(hiddenPostComments.body).includes(hiddenComment!.id));

  /* ---- Reactions ---- */
  const target = all.body.posts[1].id;
  const guestReact = await req(`/api/reports/${target}/reactions`, { method: "POST", json: { type: "HELPFUL" } });
  check("guest reaction -> 401", guestReact.status === 401);
  const citizen = await login("citizen@demo.local", "citizen123");
  const before = await db.reaction.findUnique({ where: { reportId_userId: { reportId: target, userId: (await db.user.findUnique({ where: { email: "citizen@demo.local" } }))!.id } } });
  try {
    if (before) await db.reaction.delete({ where: { id: before.id } });
    const r1 = await req(`/api/reports/${target}/reactions`, { method: "POST", cookie: citizen, json: { type: "HELPFUL" } });
    check("react HELPFUL -> mine=HELPFUL", r1.status === 200 && r1.body.mine === "HELPFUL");
    const r2 = await req(`/api/reports/${target}/reactions`, { method: "POST", cookie: citizen, json: { type: "STAY_SAFE" } });
    check("switch to STAY_SAFE replaces (helpful -1, stay safe +1)", r2.body.mine === "STAY_SAFE" && r2.body.counts.HELPFUL === r1.body.counts.HELPFUL - 1 && r2.body.counts.STAY_SAFE >= 1);
    const r3 = await req(`/api/reports/${target}/reactions`, { method: "POST", cookie: citizen, json: { type: "STAY_SAFE" } });
    check("same type again toggles off", r3.body.mine === null);
    const mineCount = await db.reaction.count({ where: { reportId: target, user: { email: "citizen@demo.local" } } });
    check("at most one reaction per user per post", mineCount === 0);
    const bad = await req(`/api/reports/${target}/reactions`, { method: "POST", cookie: citizen, json: { type: "LOVE" } });
    check("invalid reaction type -> 400", bad.status === 400);
    const pendReact = await req(`/api/reports/${pending[0].id}/reactions`, { method: "POST", cookie: citizen, json: { type: "HELPFUL" } });
    check("cannot react to pending report -> 404", pendReact.status === 404);
  } finally {
    await db.reaction.deleteMany({ where: { reportId: target, user: { email: "citizen@demo.local" } } });
    if (before) await db.reaction.create({ data: { reportId: before.reportId, userId: before.userId, type: before.type } });
  }

  /* ---- Comments ---- */
  try {
    const guest = await req(`/api/reports/${target}/comments`, { method: "POST", json: { body: "hello there" } });
    check("guest comment -> 401", guest.status === 401);
    const ok = await req(`/api/reports/${target}/comments`, { method: "POST", cookie: citizen, json: { body: `${SMOKE} Thanks, very useful reminder.` } });
    check("clean comment -> 201 visible under alias", ok.status === 201 && ok.body.held === false && ok.body.comment.alias === "Citizen-4821");
    const held = await req(`/api/reports/${target}/comments`, { method: "POST", cookie: citizen, json: { body: `${SMOKE} The man is called Ravi Menon, call him on 98470 12345` } });
    check("comment with name + phone -> held for review", held.status === 201 && held.body.held === true && held.body.comment.status === "PENDING");
    const list = await req(`/api/reports/${target}/comments`);
    const bodies = JSON.stringify(list.body);
    check("visible comment listed, held comment not listed", bodies.includes("very useful reminder") && !bodies.includes("98470"));
    const stored = await db.comment.findFirst({ where: { body: { contains: "98470" } }, select: { aiFlags: true, aiRiskLevel: true } });
    check("held comment stores screening flags", stored?.aiRiskLevel === "high" && stored.aiFlags.includes("personal_data"), stored?.aiFlags ?? "");
    const short = await req(`/api/reports/${target}/comments`, { method: "POST", cookie: citizen, json: { body: " " } });
    check("empty comment -> 400 with field error", short.status === 400 && !!short.body.fieldErrors?.body);
  } finally {
    await db.comment.deleteMany({ where: { body: { startsWith: SMOKE } } });
  }

  /* ---- Flags ---- */
  try {
    const f1 = await req("/api/flags", { method: "POST", json: { targetType: "REPORT", targetId: target, reason: `${SMOKE} States an allegation as fact` } });
    check("anonymous flag on post -> 201", f1.status === 201);
    const visible = await db.comment.findFirst({ where: { status: "VISIBLE" }, select: { id: true } });
    const f2 = await req("/api/flags", { method: "POST", cookie: citizen, json: { targetType: "COMMENT", targetId: visible!.id, reason: `${SMOKE} Abusive language` } });
    check("logged-in flag on comment -> 201", f2.status === 201);
    const f3 = await req("/api/flags", { method: "POST", json: { targetType: "REPORT", targetId: pending[0].id, reason: `${SMOKE} test reason` } });
    check("flag on unpublished report -> 404", f3.status === 404);
    const f4 = await req("/api/flags", { method: "POST", json: { targetType: "REPORT", targetId: target, reason: "x" } });
    check("flag without reason -> 400", f4.status === 400);
    const open = await db.flag.count({ where: { reason: { startsWith: SMOKE }, status: "OPEN" } });
    check("flags stored as OPEN for the admin queue", open === 2, String(open));
  } finally {
    await db.flag.deleteMany({ where: { reason: { startsWith: SMOKE } } });
  }

  console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
  process.exitCode = failures ? 1 : 0;
}
main().finally(() => db.$disconnect());
