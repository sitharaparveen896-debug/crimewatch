// Map pin and notification checks. Test databases only: npx tsx scripts/smoke-pins.ts http://localhost:3000
import { PrismaClient } from "@prisma/client";

const BASE = process.argv[2] ?? "http://localhost:3000";
const db = new PrismaClient();
let failed = 0;
function check(name: string, ok: unknown, info: unknown = "") {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? `  (${String(info)})` : ""}`);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose JSON in a test script
type J = any;

async function call(path: string, opts: { method?: string; cookie?: string; json?: unknown; form?: FormData } = {}) {
  const res = await fetch(BASE + path, {
    method: opts.method ?? "GET",
    redirect: "manual",
    headers: { origin: BASE, ...(opts.cookie ? { cookie: opts.cookie } : {}), ...(opts.json ? { "content-type": "application/json" } : {}) },
    body: opts.form ?? (opts.json ? JSON.stringify(opts.json) : undefined),
  });
  const text = await res.text();
  let body: J = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* HTML */
  }
  return { status: res.status, body, text, cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "" };
}
const login = async (who: string, password: string) => (await call("/api/auth/login", { method: "POST", json: { email: `${who}@demo.local`, password } })).cookie;

function report(pin: string, area = "kaloor") {
  const f = new FormData();
  f.set("title", "Dark stretch near the stadium gate");
  f.set("description", "The street lights near the stadium gate have been off for a week and people feel unsafe walking there.");
  f.set("category", "other");
  f.set("area", area);
  if (pin) f.set("pin", pin);
  return f;
}

async function main() {
  const [citizen, admin, police] = await Promise.all([login("citizen", "citizen123"), login("admin", "admin123"), login("police", "police123")]);
  const kaloor = await db.area.findUniqueOrThrow({ where: { slug: "kaloor" } });
  const exact = `${(kaloor.latitude + 0.00123456).toFixed(8)},${(kaloor.longitude + 0.00123456).toFixed(8)}`;

  const sent = await call("/api/reports", { method: "POST", cookie: citizen, form: report(exact) });
  check("report with a pin is accepted", sent.status === 201, sent.status);
  const row = await db.report.findUniqueOrThrow({ where: { trackingCode: sent.body.trackingCode } });
  const decimals = (n: number | null) => String(n).split(".")[1]?.length ?? 0;
  check("pin is stored rounded to 3 decimals (about 100 m)", row.pinLat !== null && decimals(row.pinLat) <= 3 && decimals(row.pinLng) <= 3, `${row.pinLat},${row.pinLng}`);
  const far = await call("/api/reports", { method: "POST", cookie: citizen, form: report("8.5241,76.9366") });
  check("pin far from the area is refused", far.status === 400 && far.body.fieldErrors?.pin, far.body?.fieldErrors?.pin);
  const junk = await call("/api/reports", { method: "POST", cookie: citizen, form: report("<script>") });
  check("invalid pin is refused", junk.status === 400 && junk.body.fieldErrors?.pin);
  const none = await call("/api/reports", { method: "POST", cookie: citizen, form: report("") });
  const noPin = await db.report.findUniqueOrThrow({ where: { trackingCode: none.body.trackingCode } });
  check("pin is optional", none.status === 201 && noPin.pinLat === null);

  const onMap = async () => (await call("/map")).text.includes(`${row.pinLat}`) && (await call("/map")).text.includes(row.id);
  check("unreviewed pin is not on the public map", !(await onMap()));

  const bell = async (cookie?: string) => (await call("/api/notifications", { cookie })).body as { scope: string; items: { id: string; title: string; href: string }[] };
  const has = (b: Awaited<ReturnType<typeof bell>>, id: string) => b.items.some((i) => i.id === id);
  check("admin is notified about the new report", has(await bell(admin), `report-${row.id}`));
  const guest = await bell();
  check("logged-out bell shows safety alerts only", guest.scope === "guest" && guest.items.length > 0 && guest.items.every((i) => i.id.startsWith("alert-")));
  check("citizen and police are not told about unreviewed reports", !JSON.stringify([await bell(citizen), await bell(police)]).includes(row.id));

  const publish = { action: "publish", title: row.title, publishedSummary: "Street lights near the stadium gate were reported as not working.", description: row.description, category: "other", area: "kaloor" };
  const pub = await call(`/api/admin/reports/${row.id}`, { method: "PATCH", cookie: admin, json: publish });
  check("admin publishes it with the pin", pub.status === 200, pub.status);
  check("published pin is on the public map", await onMap());
  check("citizen is notified that it was published", has(await bell(citizen), `mine-${row.id}-PUBLISHED`));
  const postHtml = (await call(`/posts/${row.id}`)).text;
  const pinAt = postHtml.search(new RegExp(`(?<![\\d.])${String(row.pinLat).replace(".", "\\.")}`));
  check("published post page does not give the pin", pinAt < 0, postHtml.slice(Math.max(0, pinAt - 80), pinAt + 40));

  const ref = await call(`/api/admin/reports/${row.id}/refer`, { method: "POST", cookie: admin, json: { note: "Please check the street lighting here." } });
  const referral = await db.referral.findFirstOrThrow({ where: { reportId: row.id } });
  check("police are notified about the referral", ref.status === 201 && has(await bell(police), `referral-${referral.id}`));
  check("the reporter is not told about the referral", !JSON.stringify(await bell(citizen)).toLowerCase().includes("refer"));

  await call(`/api/admin/reports/${row.id}`, { method: "PATCH", cookie: admin, json: { action: "unpublish", reason: "Checking the pin option" } });
  check("pin leaves the map when the report is taken down", !(await onMap()));
  await call(`/api/admin/reports/${row.id}`, { method: "PATCH", cookie: admin, json: { ...publish, removePin: true } });
  const after = await db.report.findUniqueOrThrow({ where: { id: row.id } });
  check("moderator can remove the pin when publishing", after.status === "PUBLISHED" && after.pinLat === null && after.pinLng === null);

  await db.referral.deleteMany({ where: { reportId: row.id } });
  await db.report.deleteMany({ where: { id: { in: [row.id, noPin.id] } } });
  await db.$disconnect();
  console.log(failed ? `${failed} check(s) FAILED` : "All checks passed");
  process.exit(failed ? 1 : 0);
}
void main();
