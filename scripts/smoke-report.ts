// Report submission / upload / tracking / AI triage smoke test (Phase 4).
//   npx tsx scripts/smoke-report.ts [baseUrl] [--expect-fallback]
// Requires a freshly started server (rate-limit buckets are in memory) and the
// seeded database. Cleans up the reports and images it creates.
//   --expect-fallback: the server runs with an unusable ANTHROPIC_API_KEY, so
//   every analysis must fall back to local analysis with a fallbackReason.
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { existsSync } from "node:fs";
import { unlink } from "node:fs/promises";
import path from "node:path";

const BASE = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://localhost:3000";
const EXPECT_FALLBACK = process.argv.includes("--expect-fallback");
const db = new PrismaClient();
const SMOKE = "[smoke-test]";
let failures = 0;
const check = (name: string, cond: boolean, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!cond) failures++;
};

interface Body {
  trackingCode?: string;
  linkedToAccount?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  report?: Record<string, unknown>;
  reports?: { trackingCode: string }[];
  total?: number;
  posts?: unknown[];
}
interface Res { status: number; body: Body; ms: number }

let ipCounter = 10;
const freshIp = () => `10.44.0.${ipCounter++}`;

async function submit(fields: Record<string, string>, opts: { image?: File; cookie?: string; ip?: string; origin?: string } = {}): Promise<Res> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  if (opts.image) form.set("image", opts.image);
  const t = Date.now();
  const r = await fetch(`${BASE}/api/reports`, {
    method: "POST",
    body: form,
    headers: { "x-forwarded-for": opts.ip ?? freshIp(), ...(opts.cookie ? { cookie: opts.cookie } : {}), ...(opts.origin ? { origin: opts.origin } : {}) },
  });
  const ms = Date.now() - t;
  let body: Body = {};
  try { body = (await r.json()) as Body; } catch { /* empty */ }
  return { status: r.status, body, ms };
}
async function get(p: string, cookie?: string): Promise<Res> {
  const t = Date.now();
  const r = await fetch(BASE + p, { headers: { "x-forwarded-for": freshIp(), ...(cookie ? { cookie } : {}) } });
  let body: Body = {};
  try { body = (await r.json()) as Body; } catch { /* html */ }
  return { status: r.status, body, ms: Date.now() - t };
}
async function login(email: string, password: string) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": freshIp() }, body: JSON.stringify({ email, password }) });
  return `cwk_session=${(r.headers.get("set-cookie") ?? "").match(/cwk_session=([^;]*)/)?.[1]}`;
}
async function waitForAnalysis(reportId: string, timeoutMs = 90_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const a = await db.aiAnalysis.findFirst({ where: { reportId }, orderBy: { createdAt: "desc" } });
    if (a) return a;
    await new Promise((r) => setTimeout(r, 300));
  }
  return null;
}

const base = (over: Record<string, string> = {}) => ({
  title: `${SMOKE} Fake courier calls asking for OTP`,
  description: "Several people in the area received calls from someone claiming to be a courier, asking for an OTP to release a parcel. Never share OTPs.",
  category: "cybercrime",
  area: "kakkanad",
  ...over,
});

async function main() {
  /* ---- Anonymous submission (AC-02, FR-07/08/10/12) ---- */
  const anon = await submit(base({ contact: "smoke-contact@example.invalid" }));
  check("anonymous submit -> 201 with tracking code", anon.status === 201 && /^CW-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(anon.body.trackingCode ?? ""), `${anon.status} ${anon.body.trackingCode ?? anon.body.error}`);
  check("submit responds without waiting for analysis (NFR-05)", anon.ms < 2000, `${anon.ms} ms`);
  const code = anon.body.trackingCode!;
  const row = await db.report.findUnique({ where: { trackingCode: code } });
  check("stored as PENDING, no author, anonymous alias", row?.status === "PENDING" && row.authorId === null && row.alias === "Anonymous citizen");
  check("optional contact stored for admins only", row?.optionalContact === "smoke-contact@example.invalid");
  const area = await db.area.findUnique({ where: { slug: "kakkanad" } });
  check("only the area centre is stored as location (NFR-12)", row?.approxLat === area?.latitude && row?.approxLng === area?.longitude);

  const feed = await get(`/api/reports?q=${encodeURIComponent("Fake courier calls asking")}`);
  check("pending report not in feed/search", feed.status === 200 && !JSON.stringify(feed.body.posts).includes(row!.id) && !/Fake courier calls asking/i.test(JSON.stringify(feed.body.posts)), `total=${feed.body.total}`);
  const detail = await get(`/api/reports/${row!.id}`);
  check("pending report detail API -> 404", detail.status === 404);
  const page = await fetch(`${BASE}/posts/${row!.id}`).then((r) => r.text());
  check("pending report page shows not found", page.includes("Page not found"));

  const audit = await db.auditLog.findFirst({ where: { targetId: row!.id, action: "REPORT_SUBMITTED" } });
  check("submission audit-logged without identity", !!audit && audit.actorId === null && !audit.details.includes("smoke-contact"));

  /* ---- AI triage (FR-36/37/38/40, AC-05) ---- */
  const a1 = await waitForAnalysis(row!.id);
  check("analysis stored after submission", !!a1);
  if (EXPECT_FALLBACK) {
    check("Claude failure falls back to local analysis", a1?.source === "LOCAL" && !!a1.fallbackReason, a1?.fallbackReason ?? "");
  } else {
    check("no key -> labelled local analysis", a1?.source === "LOCAL" && a1.model === null && a1.fallbackReason === null);
  }
  check("suggests the matching category", a1?.suggestedCategorySlug === "cybercrime", a1?.suggestedCategorySlug ?? "");
  check("summary present and neutral-length", !!a1 && a1.summary.length > 20 && a1.summary.length <= 400);
  check("contact never reaches the analysis", !!a1 && !JSON.stringify(a1).includes("smoke-contact"));
  const after = await db.report.findUnique({ where: { id: row!.id }, select: { status: true, aiRiskLevel: true } });
  check("analysis never changes status (FR-40)", after?.status === "PENDING" && after.aiRiskLevel === a1?.riskLevel);

  const pii = await submit(
    base({
      title: `${SMOKE} Man selling drugs near the market`,
      description: "A man named Suresh Nair is definitely selling drugs near the market. Call him on 98470 12345, he lives at House No. 14, Temple Road. Vehicle KL-07-AB-1234.",
      category: "other",
      area: "kaloor",
    }),
  );
  const piiRow = await db.report.findUnique({ where: { trackingCode: pii.body.trackingCode ?? "" } });
  const a2 = piiRow ? await waitForAnalysis(piiRow.id) : null;
  const flags = a2 ? (JSON.parse(a2.riskFlags) as { type: string; detail: string }[]) : [];
  check("name + phone flagged high risk (AC-04)", a2?.riskLevel === "high" && flags.some((f) => f.detail.includes("Suresh Nair")) && flags.some((f) => f.detail.includes("98470")), flags.map((f) => f.type).join(","));
  check("address, vehicle and accusation also flagged", ["identifying_details", "accusation_as_fact"].every((t) => flags.some((f) => f.type === t)) && flags.some((f) => /KL-07/.test(f.detail)));
  check("category suggestion corrects 'other' to drug trafficking", a2?.suggestedCategorySlug === "drug-trafficking", a2?.suggestedCategorySlug ?? "");
  check("summary has the personal details removed", !!a2 && !/98470|Suresh|KL-07|House No/i.test(a2.summary), a2?.summary ?? "");

  const dup = await submit(base({ title: `${SMOKE} Courier OTP scam calls again`, description: "Again got a call from a fake courier asking for an OTP to release a parcel. Never share an OTP with anyone." }));
  const dupRow = await db.report.findUnique({ where: { trackingCode: dup.body.trackingCode ?? "" } });
  const a3 = dupRow ? await waitForAnalysis(dupRow.id) : null;
  const dups = a3 ? (JSON.parse(a3.duplicates) as { reportId: string; score: number }[]) : [];
  check("likely duplicate linked (FR-37)", dups.some((d) => d.reportId === row!.id), JSON.stringify(dups));

  /* ---- Tracking (FR-12, UC-09) ---- */
  const t1 = await get(`/api/reports/track/${code}`);
  check("track by code -> 200 PENDING", t1.status === 200 && t1.body.report?.status === "PENDING");
  const leaked = JSON.stringify(t1.body).match(/optionalContact|smoke-contact|aiRiskLevel|riskFlags|authorId|description|policeNote|"id"/);
  check("tracking response exposes no internal fields", !leaked, leaked?.[0] ?? "");
  const t2 = await get(`/api/reports/track/${encodeURIComponent(code.toLowerCase().replace(/-/g, " "))}`);
  check("code is case/separator tolerant", t2.status === 200);
  check("malformed code -> 400", (await get("/api/reports/track/hello")).status === 400);
  check("unknown code -> 404", (await get("/api/reports/track/CW-ZZZZ-ZZZZ")).status === 404);
  const trackPage = await fetch(`${BASE}/track?code=${code}`).then((r) => r.status);
  check("/track page renders", trackPage === 200);
  const reportPage = await fetch(`${BASE}/report`).then(async (r) => ({ s: r.status, t: await r.text() }));
  check("/report page renders with safety warning (FR-09)", reportPage.s === 200 && reportPage.t.includes("call 112 now") && reportPage.t.includes("Do not name individuals"));

  /* ---- Logged-in submission ---- */
  const citizen = await login("citizen@demo.local", "citizen123");
  const mine = await submit(base({ title: `${SMOKE} Signal jumping at the junction`, description: "Two-wheelers keep jumping the red signal at the junction during the evening rush. Pedestrians should wait for the walk signal.", category: "traffic-safety" }), { cookie: citizen });
  const mineRow = await db.report.findUnique({ where: { trackingCode: mine.body.trackingCode ?? "" }, include: { author: { select: { email: true, alias: true } } } });
  check("logged-in submit linked to account under alias", mine.status === 201 && mine.body.linkedToAccount === true && mineRow?.author?.email === "citizen@demo.local" && mineRow.alias === "Citizen-4821");
  const myList = await get("/api/me/reports", citizen);
  check("appears in my reports (FR-05)", JSON.stringify(myList.body).includes(mine.body.trackingCode ?? "-"));
  const unlinked = await submit(base({ title: `${SMOKE} Unlinked report from a logged in user`, anonymous: "true" }), { cookie: citizen });
  const unlinkedRow = await db.report.findUnique({ where: { trackingCode: unlinked.body.trackingCode ?? "" } });
  check("'do not link' option stores no author", unlinked.status === 201 && unlinked.body.linkedToAccount === false && unlinkedRow?.authorId === null && unlinkedRow.alias === "Anonymous citizen");

  /* ---- Validation (NFR-07) ---- */
  const empty = await submit({ title: "", description: "", category: "", area: "" });
  check("missing fields -> 400 with field errors", empty.status === 400 && ["title", "description", "category", "area"].every((k) => !!empty.body.fieldErrors?.[k]), Object.keys(empty.body.fieldErrors ?? {}).join(","));
  const badCat = await submit(base({ category: "not-a-category" }));
  check("unknown category -> 400", badCat.status === 400 && !!badCat.body.fieldErrors?.category);
  const future = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 16);
  const fut = await submit(base({ observedAt: future }));
  check("future observation time -> 400", fut.status === 400 && !!fut.body.fieldErrors?.observedAt);
  const xsite = await submit(base(), { origin: "http://evil.example" });
  check("cross-origin submit blocked -> 403", xsite.status === 403);

  /* ---- Image upload (FR-11, NFR-09, AC-12) ---- */
  const jpeg = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#336699" } })
    .jpeg()
    .withExif({ IFD0: { Copyright: "smoke-test", Artist: "Private Person" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "9/1 58/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "76/1 17/1 0/1" } })
    .toBuffer();
  const inMeta = await sharp(jpeg).metadata();
  check("test JPEG really carries EXIF/GPS", !!inMeta.exif && inMeta.exif.length > 50);
  const withImg = await submit(base({ title: `${SMOKE} Report with a photo attached` }), { image: new File([jpeg], "IMG_2041.JPG", { type: "image/jpeg" }) });
  const imgRow = await db.report.findUnique({ where: { trackingCode: withImg.body.trackingCode ?? "" } });
  check("valid JPEG accepted", withImg.status === 201 && /^\/uploads\/reports\/[a-f0-9]{32}\.webp$/.test(imgRow?.imagePath ?? ""), imgRow?.imagePath ?? withImg.body.error);
  if (imgRow?.imagePath) {
    const file = path.join(process.cwd(), "public", imgRow.imagePath);
    check("stored locally with a generated name (not the original)", existsSync(file) && !imgRow.imagePath.includes("IMG_2041"));
    const outMeta = await sharp(file).metadata();
    check("EXIF/GPS stripped from stored image", !outMeta.exif && !outMeta.xmp && !outMeta.iptc, `exif=${outMeta.exif?.length ?? 0}`);
    const served = await fetch(BASE + imgRow.imagePath);
    check("image served by the app", served.status === 200 && (served.headers.get("content-type") ?? "").includes("image/webp"), `${served.status} ${served.headers.get("content-type")}`);
    const optimised = await fetch(`${BASE}/_next/image?url=${encodeURIComponent(imgRow.imagePath)}&w=640&q=75`, { headers: { accept: "image/webp" } });
    check("next/image can optimise the upload", optimised.status === 200 && (optimised.headers.get("content-type") ?? "").startsWith("image/"), `${optimised.status}`);
    const traversal = await fetch(`${BASE}/uploads/reports/${encodeURIComponent("../../../.env")}`);
    check("upload route refuses other paths", traversal.status === 404 || traversal.status === 400, String(traversal.status));
  }
  const notImage = await submit(base(), { image: new File([Buffer.from("#!/bin/sh\necho owned\n")], "evil.jpg", { type: "image/jpeg" }) });
  check("non-image renamed .jpg -> 400", notImage.status === 400 && !!notImage.body.fieldErrors?.image, notImage.body.error);
  const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#ff0000" } }).png().toBuffer();
  const mismatch = await submit(base(), { image: new File([png], "photo.jpg", { type: "image/jpeg" }) });
  check("extension/MIME vs magic-byte mismatch -> 400", mismatch.status === 400 && !!mismatch.body.fieldErrors?.image);
  const gif = await submit(base(), { image: new File([Buffer.from("GIF89a....")], "a.gif", { type: "image/gif" }) });
  check("GIF rejected", gif.status === 400);
  const huge = Buffer.alloc(5 * 1024 * 1024 + 10, 0);
  jpeg.copy(huge);
  const big = await submit(base(), { image: new File([huge], "big.jpg", { type: "image/jpeg" }) });
  check("over 5 MB rejected (413/400) with reason", (big.status === 413 || big.status === 400) && /5 MB/.test(big.body.error ?? ""), `${big.status} ${big.body.error}`);
  const orphans = await db.report.count({ where: { title: { startsWith: SMOKE }, imagePath: { not: null } } });
  check("rejected uploads create no report", orphans === 1, `with image: ${orphans}`);

  /* ---- Rate limit (NFR-08) ---- */
  const ip = freshIp();
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) codes.push((await submit({ title: "", description: "", category: "", area: "" }, { ip })).status);
  check("6th submission from one IP within the hour -> 429", codes.slice(0, 5).every((c) => c === 400) && codes[5] === 429, codes.join(","));
}

main()
  .catch((e) => {
    console.error(e);
    failures++;
  })
  .finally(async () => {
    const created = await db.report.findMany({ where: { title: { startsWith: SMOKE } }, select: { id: true, imagePath: true } });
    for (const r of created) if (r.imagePath) await unlink(path.join(process.cwd(), "public", r.imagePath)).catch(() => {});
    // Test-only cleanup of the rows this script created.
    await db.auditLog.deleteMany({ where: { targetId: { in: created.map((r) => r.id) } } });
    await db.report.deleteMany({ where: { id: { in: created.map((r) => r.id) } } });
    await db.$disconnect();
    console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
    process.exit(failures ? 1 : 0);
  });
