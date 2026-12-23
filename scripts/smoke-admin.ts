// Admin moderation / police referral smoke test (Phase 6).
//   npx tsx scripts/smoke-admin.ts [baseUrl]
// Requires a freshly started server and the seeded database. Cleans up what it creates.
import { PrismaClient } from "@prisma/client";

const BASE = process.argv[2] ?? "http://localhost:3000";
const db = new PrismaClient();
const SMOKE = "[smoke-admin]";
let failures = 0;
const check = (name: string, cond: boolean, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!cond) failures++;
};

let ip = 10;
const freshIp = () => `10.66.0.${ip++}`;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose JSON for a test script
type J = any;
interface Res { status: number; body: J; text: string }

async function call(path: string, opts: { method?: string; cookie?: string; json?: unknown; origin?: string } = {}): Promise<Res> {
  const r = await fetch(BASE + path, {
    method: opts.method ?? "GET",
    redirect: "manual",
    headers: {
      "x-forwarded-for": freshIp(),
      ...(opts.cookie ? { cookie: opts.cookie } : {}),
      ...(opts.json !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.origin ? { origin: opts.origin } : {}),
    },
    body: opts.json !== undefined ? JSON.stringify(opts.json) : undefined,
  });
  const text = await r.text();
  let body: J = null;
  try { body = JSON.parse(text); } catch { /* html */ }
  return { status: r.status, body, text };
}
async function login(email: string, password: string) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": freshIp() }, body: JSON.stringify({ email, password }) });
  const m = (r.headers.get("set-cookie") ?? "").match(/cwk_session=([^;]*)/);
  return { status: r.status, cookie: m ? `cwk_session=${m[1]}` : "" };
}
async function submit(fields: Record<string, string>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  const r = await fetch(`${BASE}/api/reports`, { method: "POST", body: form, headers: { "x-forwarded-for": freshIp() } });
  const body = (await r.json()) as { trackingCode: string };
  const row = await db.report.findUniqueOrThrow({ where: { trackingCode: body.trackingCode }, select: { id: true } });
  return { id: row.id, code: body.trackingCode };
}
async function waitForAnalysis(reportId: string, after = new Date(0)) {
  for (let i = 0; i < 300; i++) {
    const a = await db.aiAnalysis.findFirst({ where: { reportId, createdAt: { gt: after } }, orderBy: { createdAt: "desc" } });
    if (a) return a;
    await new Promise((r) => setTimeout(r, 300));
  }
  return null;
}
const areaCount = async (slug: string) => ((await call(`/api/areas/${slug}`)).body?.area?.count as number) ?? -1;

async function main() {
  const startedAt = new Date();
  const created = { reports: [] as string[], users: [] as string[], alerts: [] as string[], insights: [] as string[], flags: [] as string[] };
  const restore: (() => Promise<unknown>)[] = [];

  const admin = (await login("admin@demo.local", "admin123")).cookie;
  const police = (await login("police@demo.local", "police123")).cookie;
  const citizen = (await login("citizen@demo.local", "citizen123")).cookie;
  check("demo admin, police and citizen can log in", Boolean(admin && police && citizen));

  try {
    /* ---------------- AC-09 / FR-04: access control ---------------- */
    check("anonymous -> /api/admin/queue 401", (await call("/api/admin/queue")).status === 401);
    check("anonymous -> /api/police/referrals 401", (await call("/api/police/referrals")).status === 401);
    check("citizen -> /api/admin/queue 403", (await call("/api/admin/queue", { cookie: citizen })).status === 403);
    check("citizen -> /api/police/referrals 403", (await call("/api/police/referrals", { cookie: citizen })).status === 403);
    check("citizen -> /admin page 403", (await call("/admin", { cookie: citizen })).status === 403);
    check("citizen -> /police page 403", (await call("/police", { cookie: citizen })).status === 403);
    check("police -> /api/admin/queue 403", (await call("/api/admin/queue", { cookie: police })).status === 403);
    check("police -> /admin/queue page 403", (await call("/admin/queue", { cookie: police })).status === 403);
    check("anonymous -> /admin redirects to login", [302, 303, 307, 308].includes((await call("/admin")).status));

    /* ---------------- Queue + AI triage ---------------- */
    const area = "kakkanad";
    const pii = await submit({
      title: `${SMOKE} Suspicious calls near the hostel`,
      description: "A man named Ravi Kumar keeps calling students from 9847012345 and asking for OTP codes near the Infopark hostel gate.",
      category: "cybercrime",
      area,
    });
    created.reports.push(pii.id);
    const analysis = await waitForAnalysis(pii.id);
    check("AI triage stored for the new report (FR-36)", Boolean(analysis), analysis ? `${analysis.source} ${analysis.riskLevel}` : "none");
    const queue = await call("/api/admin/queue?view=open", { cookie: admin });
    const qi = queue.body.items.find((x: J) => x.id === pii.id);
    check("queue lists the pending report with AI risk and flags (FR-32)", qi && qi.ai?.riskLevel === "high" && qi.ai.flagTypes.includes("personal_data"), JSON.stringify(qi?.ai?.flagTypes));
    check("queue filters by category and area", (await call(`/api/admin/queue?view=open&category=cybercrime&area=${area}`, { cookie: admin })).body.items.some((x: J) => x.id === pii.id) && !(await call(`/api/admin/queue?view=open&area=aluva`, { cookie: admin })).body.items.some((x: J) => x.id === pii.id));
    const review = await call(`/api/admin/reports/${pii.id}`, { cookie: admin });
    check("review data includes local/Claude label and summary", review.status === 200 && ["LOCAL", "CLAUDE"].includes(review.body.analysis.source) && review.body.analysis.summary.length > 10);

    /* ---------------- AC-04: cannot publish with identifying details ---------------- */
    const summary = "Residents reported calls asking students for OTP codes near the Infopark area. Never share OTPs.";
    const url = `/api/admin/reports/${pii.id}`;
    const raw = await call(url, { method: "PATCH", cookie: admin, json: { action: "publish", title: "Calls asking students for OTP codes", publishedSummary: summary, description: (await db.report.findUniqueOrThrow({ where: { id: pii.id } })).description, category: "cybercrime", area } });
    check("publish unedited (name + phone) -> 422 with blockers (AC-04)", raw.status === 422 && raw.body.blockers?.length >= 2, `${raw.status} ${JSON.stringify(raw.body?.blockers)}`);
    const half = await call(url, { method: "PATCH", cookie: admin, json: { action: "publish", title: "Calls asking students for OTP codes", publishedSummary: summary, description: "Someone keeps calling students from 98470 12345 asking for OTP codes near the hostel gate.", category: "cybercrime", area } });
    check("publish with the phone number still present -> 422", half.status === 422, String(half.status));
    const shortSum = await call(url, { method: "PATCH", cookie: admin, json: { action: "publish", title: "Calls asking for OTPs", publishedSummary: "short", description: "x".repeat(40), category: "cybercrime", area } });
    check("publish with too-short summary -> 400 fieldErrors", shortSum.status === 400 && Boolean(shortSum.body.fieldErrors?.publishedSummary));
    const xsite = await call(url, { method: "PATCH", cookie: admin, origin: "http://evil.example", json: { action: "reject", reason: "cross-site test" } });
    check("cross-site moderation request -> 403 (CSRF)", xsite.status === 403);
    const policeTry = await call(url, { method: "PATCH", cookie: police, json: { action: "reject", reason: "police should not" } });
    check("police cannot moderate -> 403", policeTry.status === 403);

    /* ---------------- AC-03: publish after edit-for-safety ---------------- */
    const before = await areaCount(area);
    const pub = await call(url, {
      method: "PATCH",
      cookie: admin,
      json: { action: "publish", title: "Calls asking students for OTP codes", publishedSummary: summary, description: "A caller has been asking students near the hostel area for OTP codes, claiming to be from a courier company. No genuine courier needs your OTP.", category: "cybercrime", area },
    });
    check("publish after editing -> 200 PUBLISHED (AC-03)", pub.status === 200 && pub.body.status === "PUBLISHED", `${pub.status} ${pub.body?.error ?? ""}`);
    const feed = await call(`/api/reports?q=${encodeURIComponent("asking students for OTP")}`);
    const post = feed.body.posts?.find((p: J) => p.id === pii.id);
    check("post appears in the feed under the alias only", post && post.alias === "Anonymous citizen" && !/Ravi|9847/.test(JSON.stringify(post)));
    check("area concern count increased (AC-03)", (await areaCount(area)) === before + 1, `${before} -> ${await areaCount(area)}`);
    check("audit entry REPORT_PUBLISHED by the admin", Boolean(await db.auditLog.findFirst({ where: { action: "REPORT_PUBLISHED", targetId: pii.id, actor: { email: "admin@demo.local" } } })));
    check("cannot reject a published report -> 409", (await call(url, { method: "PATCH", cookie: admin, json: { action: "reject", reason: "too late now" } })).status === 409);

    /* ---------------- UC-06 / UC-07: refer to police ---------------- */
    const refer = await call(`${url}/refer`, { method: "POST", cookie: admin, json: { note: "Several similar OTP-call reports from this area." } });
    check("refer published report -> 201 REFERRED", refer.status === 201 && refer.body.status === "REFERRED");
    check("referring twice -> 409", (await call(`${url}/refer`, { method: "POST", cookie: admin, json: { note: "Second referral attempt." } })).status === 409);
    check("referred post stays public", (await call(`/api/reports?q=${encodeURIComponent("asking students for OTP")}`)).body.posts?.some((p: J) => p.id === pii.id));
    const plist = await call("/api/police/referrals", { cookie: police });
    const mine = plist.body.referrals?.find((r: J) => r.report.id === pii.id);
    check("police list shows the referral", plist.status === 200 && Boolean(mine));
    const allIds = new Set((await db.referral.findMany({ select: { reportId: true } })).map((r) => r.reportId));
    check("police list contains only referred reports (FR-35)", (await call("/api/police/referrals?status=all", { cookie: police })).body.referrals.every((r: J) => allIds.has(r.report.id)));
    const pjson = JSON.stringify((await call("/api/police/referrals?status=all", { cookie: police })).body) + JSON.stringify((await call(`/api/police/referrals/${mine.id}`, { cookie: police })).body);
    const leak = pjson.match(/"alias"|authorId|optionalContact|trackingCode|email|"author"/);
    check("police JSON never exposes reporter identity (AC-09)", !leak, leak?.[0] ?? "");
    const ppage = await call(`/police/${mine.id}`, { cookie: police });
    check("police detail page renders without the tracking code", ppage.status === 200 && ppage.text.includes("Calls asking students for OTP codes") && !ppage.text.includes(pii.code));
    const pupd = await call(`/api/police/referrals/${mine.id}`, { method: "PATCH", cookie: police, json: { policeStatus: "UNDER_REVIEW", policeNote: "Logged with cyber cell." } });
    check("police can update status and internal note", pupd.status === 200 && (await db.referral.findUniqueOrThrow({ where: { id: mine.id } })).policeStatus === "UNDER_REVIEW");
    check("police note is not exposed on public tracking", !JSON.stringify((await call(`/api/reports/track/${pii.code}`)).body).includes("cyber cell"));
    check("citizen cannot update referral -> 403", (await call(`/api/police/referrals/${mine.id}`, { method: "PATCH", cookie: citizen, json: { policeStatus: "CLOSED" } })).status === 403);
    check("invalid police status -> 400", (await call(`/api/police/referrals/${mine.id}`, { method: "PATCH", cookie: police, json: { policeStatus: "ARRESTED" } })).status === 400);

    /* ---------------- unpublish (Section 9 rule 5) ---------------- */
    const unpub = await call(url, { method: "PATCH", cookie: admin, json: { action: "unpublish", reason: "Reader flagged accuracy" } });
    check("unpublish -> IN_REVIEW", unpub.status === 200 && unpub.body.status === "IN_REVIEW");
    check("unpublished post leaves feed and area counts at once", !(await call(`/api/reports?q=${encodeURIComponent("asking students for OTP")}`)).body.posts?.some((p: J) => p.id === pii.id) && (await areaCount(area)) === before);
    const rej = await call(url, { method: "PATCH", cookie: admin, json: { action: "reject", reason: "Could not be confirmed as a general concern." } });
    check("reject with reason -> REJECTED", rej.status === 200 && rej.body.status === "REJECTED");
    const track = await call(`/api/reports/track/${pii.code}`);
    check("reporter sees the rejection reason when tracking", track.body.report?.rejectionReason === "Could not be confirmed as a general concern.");
    check("rejecting twice -> 409", (await call(url, { method: "PATCH", cookie: admin, json: { action: "reject", reason: "again please" } })).status === 409);

    /* ---------------- request changes -> resubmit (SRS 5.2) ---------------- */
    const ch = await submit({ title: `${SMOKE} Bike theft near the metro`, description: "My bike KL-07-AB-1234 was taken from the metro parking in the evening, others should use a disc lock.", category: "theft-robbery", area: "edappally" });
    created.reports.push(ch.id);
    await waitForAnalysis(ch.id);
    check("refer a pending report -> 409", (await call(`/api/admin/reports/${ch.id}/refer`, { method: "POST", cookie: admin, json: { note: "Not reviewed yet, should fail." } })).status === 409);
    const rc = await call(`/api/admin/reports/${ch.id}`, { method: "PATCH", cookie: admin, json: { action: "request_changes", note: "Please remove the vehicle number." } });
    check("request changes -> CHANGES_REQUESTED", rc.status === 200 && rc.body.status === "CHANGES_REQUESTED");
    const t1 = (await call(`/api/reports/track/${ch.code}`)).body.report;
    check("tracking shows the note and editable text", t1?.moderatorNote === "Please remove the vehicle number." && t1?.editable?.description?.includes("KL-07"));
    const beforeResub = new Date();
    const rs = await call(`/api/reports/track/${ch.code}`, { method: "PATCH", json: { title: "Bike theft near the metro parking", description: "A bike was taken from the metro parking in the evening. Others should use a disc lock and park in lit areas." } });
    check("resubmit -> back to PENDING", rs.status === 200 && rs.body.report?.status === "PENDING" && rs.body.report?.editable === null);
    check("resubmission re-runs AI triage", Boolean(await waitForAnalysis(ch.id, beforeResub)));
    check("resubmit audit entry written", Boolean(await db.auditLog.findFirst({ where: { action: "REPORT_RESUBMITTED", targetId: ch.id } })));
    check("resubmitting when not requested -> 409", (await call(`/api/reports/track/${ch.code}`, { method: "PATCH", json: { title: "Another edit of the title", description: "Trying to edit again without a request from moderators." } })).status === 409);
    check("resubmit validates input -> 400", (await call(`/api/reports/track/${ch.code}`, { method: "PATCH", json: { title: "x", description: "y" } })).status === 400);

    /* ---------------- escalate, merge, delete ---------------- */
    const esc = await call(`/api/admin/reports/${ch.id}`, { method: "PATCH", cookie: admin, json: { action: "escalate", note: "Second opinion please" } });
    check("escalate -> IN_REVIEW", esc.status === 200 && esc.body.status === "IN_REVIEW");
    const q2 = await call("/api/admin/queue?view=open", { cookie: admin });
    check("escalated report is first in the queue", q2.body.items[0]?.id === ch.id && q2.body.items[0]?.escalated === true);
    const dup = await submit({ title: `${SMOKE} Bike stolen from metro parking`, description: "A bike was taken from the metro parking in the evening, use a disc lock and park in lit areas please.", category: "theft-robbery", area: "edappally" });
    created.reports.push(dup.id);
    const dupA = await waitForAnalysis(dup.id);
    check("AI links the likely duplicate (FR-37)", JSON.parse(dupA?.duplicates ?? "[]").some((d: J) => d.reportId === ch.id));
    const merge = await call(`/api/admin/reports/${dup.id}`, { method: "PATCH", cookie: admin, json: { action: "merge", intoId: ch.id } });
    check("merge duplicate -> REJECTED with duplicateOfId", merge.status === 200 && (await db.report.findUniqueOrThrow({ where: { id: dup.id } })).duplicateOfId === ch.id);
    check("merging into itself -> 400", (await call(`/api/admin/reports/${ch.id}`, { method: "PATCH", cookie: admin, json: { action: "merge", intoId: ch.id } })).status === 400);
    const del = await call(`/api/admin/reports/${dup.id}`, { method: "PATCH", cookie: admin, json: { action: "delete", reason: "Test cleanup" } });
    check("soft delete -> tracking 404", del.status === 200 && (await call(`/api/reports/track/${dup.code}`)).status === 404);
    check("unknown action -> 400", (await call(`/api/admin/reports/${ch.id}`, { method: "PATCH", cookie: admin, json: { action: "auto_publish" } })).status === 400);

    /* ---------------- comments and flags ---------------- */
    const vc = await db.comment.findFirstOrThrow({ where: { status: "VISIBLE", deletedAt: null, report: { status: "PUBLISHED" } }, select: { id: true, reportId: true } });
    restore.push(() => db.comment.update({ where: { id: vc.id }, data: { status: "VISIBLE" } }));
    const fl = await call("/api/flags", { method: "POST", json: { targetType: "COMMENT", targetId: vc.id, reason: `${SMOKE} contains a personal detail` } });
    check("reader flag created", fl.status === 201);
    const flag = await db.flag.findFirstOrThrow({ where: { targetId: vc.id, reason: { startsWith: SMOKE } }, orderBy: { createdAt: "desc" } });
    created.flags.push(flag.id);
    const hide = await call(`/api/admin/comments/${vc.id}`, { method: "PATCH", cookie: admin, json: { action: "hide" } });
    check("hide comment -> HIDDEN and flag resolved", hide.status === 200 && (await db.comment.findUniqueOrThrow({ where: { id: vc.id } })).status === "HIDDEN" && (await db.flag.findUniqueOrThrow({ where: { id: flag.id } })).status === "RESOLVED");
    const postPage = await call(`/posts/${vc.reportId}`);
    const hiddenBody = (await db.comment.findUniqueOrThrow({ where: { id: vc.id } })).body;
    check("hidden comment is gone from the post page", !postPage.text.includes(hiddenBody.slice(0, 30)));
    check("show comment -> VISIBLE", (await call(`/api/admin/comments/${vc.id}`, { method: "PATCH", cookie: admin, json: { action: "show" } })).status === 200 && (await db.comment.findUniqueOrThrow({ where: { id: vc.id } })).status === "VISIBLE");
    check("handled flag cannot be resolved again -> 409", (await call(`/api/admin/flags/${flag.id}`, { method: "PATCH", cookie: admin, json: { action: "resolve" } })).status === 409);

    /* ---------------- AC-10 alerts ---------------- */
    const past = await call("/api/admin/alerts", { method: "POST", cookie: admin, json: { title: `${SMOKE} Expired alert`, body: "This alert expired yesterday and must not display.", severity: "WARNING", area: "", startsAt: new Date(Date.now() - 3 * 86_400_000).toISOString(), expiresAt: new Date(Date.now() - 86_400_000).toISOString() } });
    created.alerts.push(past.body.id);
    const live = await call("/api/admin/alerts", { method: "POST", cookie: admin, json: { title: `${SMOKE} Active alert`, body: "Temporary test alert that should display right now.", severity: "INFO", area: "kaloor", expiresAt: new Date(Date.now() + 86_400_000).toISOString() } });
    created.alerts.push(live.body.id);
    check("create alerts -> 201", past.status === 201 && live.status === 201 && past.body.active === false && live.body.active === true);
    const home = await call("/");
    check("expired alert does not display; active alert shows on home (AC-10)", !home.text.includes("Expired alert") && home.text.includes("Active alert"));
    check("active area alert shows on the map data", ((await call("/api/areas/kaloor")).body.alerts as J[]).some((a) => a.title.includes("Active alert")));
    check("expiry before start -> 400", (await call("/api/admin/alerts", { method: "POST", cookie: admin, json: { title: "Bad alert dates", body: "Expiry before the start time.", severity: "INFO", area: "", startsAt: new Date(Date.now() + 86_400_000).toISOString(), expiresAt: new Date().toISOString() } })).status === 400);
    await call(`/api/admin/alerts/${live.body.id}`, { method: "DELETE", cookie: admin });
    check("ending an alert hides it", !(await call("/")).text.includes("Active alert"));

    /* ---------------- users ---------------- */
    const email = `smoke-officer-${Date.now()}@demo.local`;
    const cu = await call("/api/admin/users", { method: "POST", cookie: admin, json: { name: "Smoke Officer", email, password: "officer-pass-123", role: "POLICE" } });
    created.users.push(cu.body.id);
    check("admin creates a police account (SRS 2.6)", cu.status === 201 && /^Officer-\d{4}$/.test(cu.body.alias));
    const ol = await login(email, "officer-pass-123");
    check("new police account can log in and see referrals", ol.status === 200 && (await call("/api/police/referrals", { cookie: ol.cookie })).status === 200);
    check("duplicate email -> 409", (await call("/api/admin/users", { method: "POST", cookie: admin, json: { name: "Smoke Officer", email, password: "officer-pass-123", role: "POLICE" } })).status === 409);
    await call(`/api/admin/users/${cu.body.id}`, { method: "PATCH", cookie: admin, json: { isActive: false } });
    check("deactivation ends the session immediately", (await call("/api/police/referrals", { cookie: ol.cookie })).status === 401 && (await login(email, "officer-pass-123")).status === 403);
    const self = await db.user.findUniqueOrThrow({ where: { email: "admin@demo.local" } });
    check("admin cannot demote themselves -> 400", (await call(`/api/admin/users/${self.id}`, { method: "PATCH", cookie: admin, json: { role: "USER" } })).status === 400);
    const dd = await call(`/api/admin/users/${cu.body.id}`, { method: "DELETE", cookie: admin });
    const erased = await db.user.findUniqueOrThrow({ where: { id: cu.body.id } });
    check("delete personal data anonymises the account (NFR-13)", dd.status === 200 && erased.email.endsWith("@deleted.invalid") && erased.name === "Deleted user" && !erased.isActive);

    /* ---------------- settings, insights, stats, audit ---------------- */
    check("thresholds must increase -> 400", (await call("/api/admin/settings", { method: "PATCH", cookie: admin, json: { moderate: 8, high: 4, critical: 12, windowDays: 30 } })).status === 400);
    const ins = await call("/api/admin/insights", { method: "POST", cookie: admin, json: { area: "mg-road" } });
    created.insights.push(ins.body.id);
    check("draft area insight (FR-39)", ins.status === 201 && ["LOCAL", "CLAUDE"].includes(ins.body.source));
    const priorApproved = await db.areaInsight.findMany({ where: { area: { slug: "mg-road" }, approved: true, id: { not: ins.body.id } }, select: { id: true, approvedAt: true } });
    restore.push(async () => {
      for (const p of priorApproved) await db.areaInsight.update({ where: { id: p.id }, data: { approved: true, approvedAt: p.approvedAt } });
    });
    const insightText = (JSON.parse((await db.areaInsight.findUniqueOrThrow({ where: { id: ins.body.id } })).content) as { patterns: string[] }).patterns[0]!;
    check("unapproved insight is not public", !(await call("/areas/mg-road")).text.includes(insightText.slice(0, 40)) || priorApproved.length > 0);
    await call(`/api/admin/insights/${ins.body.id}`, { method: "PATCH", cookie: admin, json: { action: "approve" } });
    check("approved insight shows on the area page", (await call("/areas/mg-road")).text.includes("Patterns noticed"));
    check("insight text contains no phone numbers or named people", !/\d{10}|named /i.test(insightText));
    const stats = await call("/api/admin/stats", { cookie: admin });
    check("dashboard metrics (FR-34)", stats.status === 200 && ["pending", "publishedWeek", "rejectedWeek", "byCategory", "byArea", "flaggedComments"].every((k) => k in stats.body));
    const auditRes = await call("/api/admin/audit?action=REPORT_PUBLISHED", { cookie: admin });
    check("audit log lists actions with actor", auditRes.status === 200 && auditRes.body.rows.some((r: J) => r.targetId === pii.id && r.actor.startsWith("Moderator")));
    check("audit log has no delete route (append-only)", [404, 405].includes((await call("/api/admin/audit", { method: "DELETE", cookie: admin })).status));
    const expected = ["REPORT_PUBLISHED", "REPORT_REFERRED", "REPORT_UNPUBLISHED", "REPORT_REJECTED", "REPORT_CHANGES_REQUESTED", "REPORT_ESCALATED", "REPORT_MERGED", "REPORT_DELETED", "COMMENT_HIDE", "ALERT_CREATED", "USER_CREATED", "USER_DATA_DELETED", "INSIGHT_APPROVED", "REFERRAL_UPDATED"];
    const got = new Set((await db.auditLog.findMany({ where: { createdAt: { gte: startedAt } }, select: { action: true } })).map((a) => a.action));
    const missing = expected.filter((a) => !got.has(a));
    check("every action wrote an audit entry (FR-33)", missing.length === 0, missing.join(","));

    /* ---------------- pages render ---------------- */
    for (const p of ["/admin", "/admin/queue", `/admin/queue/${ch.id}`, "/admin/flags", "/admin/alerts", "/admin/areas", "/admin/categories", "/admin/users", "/admin/audit"]) {
      const r = await call(p, { cookie: admin });
      check(`admin page ${p} renders`, r.status === 200 && !/Application error|Internal Server Error/.test(r.text), String(r.status));
    }
    const qpage = await call(`/admin/queue/${ch.id}`, { cookie: admin });
    check("review page shows AI triage label", /Local analysis|Claude analysis/.test(qpage.text));
    check("police list page renders", (await call("/police", { cookie: police })).status === 200);
  } finally {
    /* ---------------- cleanup ---------------- */
    for (const fn of restore) await fn().catch(() => undefined);
    const ids = created.reports;
    await db.referral.deleteMany({ where: { reportId: { in: ids } } });
    await db.flag.deleteMany({ where: { OR: [{ id: { in: created.flags } }, { reason: { startsWith: SMOKE } }] } });
    await db.report.deleteMany({ where: { id: { in: ids } } });
    await db.alert.deleteMany({ where: { id: { in: created.alerts.filter(Boolean) } } });
    await db.areaInsight.deleteMany({ where: { id: { in: created.insights.filter(Boolean) } } });
    await db.session.deleteMany({ where: { userId: { in: created.users.filter(Boolean) } } });
    await db.user.deleteMany({ where: { id: { in: created.users.filter(Boolean) } } });
    // Test hygiene only: the app itself never deletes audit rows.
    await db.auditLog.deleteMany({ where: { createdAt: { gte: startedAt } } });
    const seededRef = await db.referral.findFirst({ where: { report: { isDemo: true } } });
    if (seededRef) await db.referral.updateMany({ where: { policeNote: "Logged with cyber cell." }, data: { policeStatus: "RECEIVED", policeNote: null } });
  }

  console.log(failures === 0 ? "\nAll checks passed" : `\n${failures} check(s) failed`);
  await db.$disconnect();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
