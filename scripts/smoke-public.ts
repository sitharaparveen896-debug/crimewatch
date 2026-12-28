// Public pages smoke test (Phase 7): alerts, tips, about/privacy/terms, emergency strip.
//   npx tsx scripts/smoke-public.ts [baseUrl]
// Requires the seeded database. Cleans up what it creates.
import { PrismaClient } from "@prisma/client";

const BASE = process.argv[2] ?? "http://localhost:3000";
const db = new PrismaClient();
const SMOKE = "[smoke-public]";
let failures = 0;
const check = (name: string, cond: boolean, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!cond) failures++;
};
let ip = 10;
const freshIp = () => `10.77.0.${ip++}`;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose JSON for a test script
type J = any;

async function call(path: string, opts: { method?: string; cookie?: string; json?: unknown } = {}) {
  const r = await fetch(BASE + path, {
    method: opts.method ?? "GET",
    redirect: "manual",
    headers: { "x-forwarded-for": freshIp(), ...(opts.cookie ? { cookie: opts.cookie } : {}), ...(opts.json !== undefined ? { "content-type": "application/json" } : {}) },
    body: opts.json !== undefined ? JSON.stringify(opts.json) : undefined,
  });
  const text = await r.text();
  let body: J = null;
  try { body = JSON.parse(text); } catch { /* html */ }
  return { status: r.status, body, text };
}
/** Visible text only: React inserts <!-- --> between adjacent text nodes. */
const plain = (html: string) => html.replace(/<!-- -->/g, "").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&");

async function main() {
  const r = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": freshIp() }, body: JSON.stringify({ email: "admin@demo.local", password: "admin123" }) });
  const admin = `cwk_session=${(r.headers.get("set-cookie") ?? "").match(/cwk_session=([^;]*)/)?.[1]}`;
  const created: { tips: string[]; alerts: string[] } = { tips: [], alerts: [] };

  try {
    /* ---------- every public page renders with the emergency strip (FR-31) ---------- */
    const pages = ["/", "/map", "/alerts", "/tips", "/about", "/privacy", "/terms", "/report", "/track", "/login", "/register"];
    for (const p of pages) {
      const res = await call(p);
      const t = plain(res.text);
      check(`${p} renders with 112 / 1091 / 1930 strip`, res.status === 200 && /112/.test(t) && /1091/.test(t) && /1930/.test(t) && !/Application error/.test(t), String(res.status));
    }

    /* ---------- alerts (FR-29, AC-10) ---------- */
    const now = new Date();
    const expired = await db.alert.findFirst({ where: { expiresAt: { lt: now } } });
    const api = await call("/api/alerts");
    check("GET /api/alerts returns only active alerts", api.status === 200 && api.body.alerts.length > 0 && api.body.alerts.every((a: J) => new Date(a.expiresAt) > now && new Date(a.startsAt) <= now));
    check("seeded expired alert is excluded from the API and page", Boolean(expired) && !api.body.alerts.some((a: J) => a.id === expired!.id) && !plain((await call("/alerts")).text).includes(expired!.title));
    check("unknown area -> 404", (await call("/api/alerts?area=atlantis")).status === 404);
    const area = await db.area.findFirstOrThrow({ where: { slug: "fort-kochi" } });
    const later = await call("/api/admin/alerts", { method: "POST", cookie: admin, json: { title: `${SMOKE} Future alert`, body: "This alert starts tomorrow and must not show yet.", severity: "INFO", area: "", startsAt: new Date(Date.now() + 86_400_000).toISOString(), expiresAt: new Date(Date.now() + 2 * 86_400_000).toISOString() } });
    const local = await call("/api/admin/alerts", { method: "POST", cookie: admin, json: { title: `${SMOKE} Fort Kochi ferry crowding`, body: "Crowding at the ferry jetty this weekend; keep belongings close.", severity: "WARNING", area: area.slug, expiresAt: new Date(Date.now() + 86_400_000).toISOString() } });
    created.alerts.push(later.body?.id, local.body?.id);
    check("not-yet-started alert is hidden", !plain((await call("/alerts")).text).includes("Future alert"));
    const fk = await call("/alerts?area=fort-kochi");
    check("area filter shows area + city-wide alerts", plain(fk.text).includes("Fort Kochi ferry crowding") && /City-wide/.test(plain(fk.text)));
    const other = await call("/alerts?area=aluva");
    // The strip under the header names every active alert, so look for the text of the alert card.
    check("area filter hides other areas' alerts", plain(fk.text).includes("Crowding at the ferry jetty") && !plain(other.text).includes("Crowding at the ferry jetty"));
    check("/api/alerts?area= matches", (await call("/api/alerts?area=fort-kochi")).body.alerts.some((a: J) => a.title.includes("ferry crowding")) && !(await call("/api/alerts?area=aluva")).body.alerts.some((a: J) => a.title.includes("ferry crowding")));

    /* ---------- tips library (FR-30) ---------- */
    const tips = await call("/api/tips");
    const cats = await db.category.count({ where: { isActive: true } });
    check("GET /api/tips lists every active category with tips", tips.status === 200 && tips.body.categories.length === cats && tips.body.categories.every((c: J) => c.safetyTip && Array.isArray(c.tips)));
    check("GET /api/tips?category=cybercrime narrows", (await call("/api/tips?category=cybercrime")).body.categories.length === 1);
    check("unknown tips category -> 404", (await call("/api/tips?category=nope")).status === 404);
    const tipsPage = plain((await call("/tips")).text);
    const someTip = await db.safetyTip.findFirstOrThrow({ where: { category: { isActive: true } } });
    check("/tips shows category sections and tips", tipsPage.includes("Cybercrime") && tipsPage.includes(someTip.title) && /id="cybercrime"/.test(tipsPage));
    const nt = await call("/api/admin/tips", { method: "POST", cookie: admin, json: { title: `${SMOKE} Lock your scooter`, body: "Use a disc lock and park under street lights whenever possible.", category: "theft-robbery", sortOrder: 99 } });
    created.tips.push(nt.body?.id);
    check("admin-added tip appears on /tips at once (not baked at build)", nt.status === 201 && plain((await call("/tips")).text).includes("Lock your scooter"), String(nt.status));
    check("/alerts links to the tips library", (await call("/alerts")).text.includes('href="/tips"'));

    /* ---------- policy pages (NFR-13, SRS privacy in AI) ---------- */
    const privacy = plain((await call("/privacy")).text);
    check("privacy states what is sent to Claude", /Sent to Claude/.test(privacy) && /title and description/.test(privacy));
    check("privacy states what is never sent", /Never sent/.test(privacy) && /passwords/.test(privacy) && /contact details/.test(privacy));
    check("privacy covers retention and deletion", /How long we keep data/.test(privacy) && /Deleting your data/.test(privacy));
    check("privacy says AI never decides", /never publishes, rejects or contacts/.test(privacy));
    const terms = plain((await call("/terms")).text);
    check("terms forbid naming people and explain moderation", /Do not name or identify anyone/.test(terms) && /Moderation/.test(terms) && /not an emergency service/i.test(terms));
    const about = plain((await call("/about")).text);
    check("about explains review, map and disclaimer", /human moderator decides/.test(about) && /or a source of official crime statistics/.test(about) && /never record where a reporter is/.test(about));
    check("report form links terms and AI processing", (await call("/report")).text.includes('href="/privacy#ai"'));
    check("register links privacy and terms", /href="\/privacy"/.test((await call("/register")).text) && /href="\/terms"/.test((await call("/register")).text));
    const home = (await call("/")).text;
    check("footer has About/Privacy/Terms/Safety tips", ['href="/about"', 'href="/privacy"', 'href="/terms"', 'href="/tips"'].every((h) => home.includes(h)));
    check("pages set descriptive titles", /<title>Privacy notice · CrimeWatch Kochi<\/title>/.test((await call("/privacy")).text) && /<title>Safety tips · CrimeWatch Kochi<\/title>/.test((await call("/tips")).text));
  } finally {
    await db.safetyTip.deleteMany({ where: { OR: [{ id: { in: created.tips.filter(Boolean) } }, { title: { startsWith: SMOKE } }] } });
    await db.alert.deleteMany({ where: { OR: [{ id: { in: created.alerts.filter(Boolean) } }, { title: { startsWith: SMOKE } }] } });
    await db.auditLog.deleteMany({ where: { OR: [{ targetId: { in: [...created.tips, ...created.alerts].filter(Boolean) } }] } });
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
