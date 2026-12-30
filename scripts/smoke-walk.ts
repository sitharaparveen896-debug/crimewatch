// Walk With Me checks: the rules, the encryption and the API. Test databases only: npx tsx scripts/smoke-walk.ts http://localhost:3000
import { PrismaClient } from "@prisma/client";
import { alongRoute, applyAnswer, applyFix, applyTick, clock, offLimit, statusOf, straightRoute, suggestMinutes, thinOut, viewOf, type Fix, type Point, type Walk, type WalkView } from "@/lib/walk";
import { newWalkKey, readWalkLink, seal, unseal, walkLink } from "@/lib/walk-crypto";

const BASE = process.argv[2] ?? "http://localhost:3000";
const db = new PrismaClient();
let failed = 0;
function check(name: string, ok: unknown, info: unknown = "") {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? `  (${String(info)})` : ""}`);
}

const T = 1_000_000_000_000;
const LAT = 9.98;
const M = 1 / 111_195; // one metre in degrees of latitude
const E = M / Math.cos((LAT * Math.PI) / 180);
/** East and north of the start, in metres. */
const at = (e: number, n: number): Point => [76.3 + e * E, LAT + n * M];
const fix = (e: number, n: number, time: number, acc = 10): Fix => ({ lng: at(e, n)[0], lat: at(e, n)[1], acc, time });
const near = (a: number, b: number, by = 3) => Math.abs(a - b) <= by;

/** 1 km east, then 500 m north. */
const walk = (): Walk => ({
  to: "Test", dest: { lng: at(1000, 500)[0], lat: at(1000, 500)[1] },
  route: { points: [at(0, 0), at(1000, 0), at(1000, 500)], metres: 1500, seconds: 1200, straight: false },
  startedAt: T, eta: T + 30 * 60_000, pos: null, trail: [], offSince: null, okUntil: 0, question: null, askedArrive: false, sos: false, share: null, ended: null, owner: "x",
});

function rules() {
  const w0 = walk();
  const mid = alongRoute(fix(400, 30, T), w0.route.points);
  check("distance to the route and the rest of it", near(mid.off, 30) && near(mid.left, 1100), JSON.stringify(mid));
  check("nothing left at the end, all of it at the start", near(alongRoute(fix(1000, 500, T), w0.route.points).left, 0) && near(alongRoute(fix(0, 0, T), w0.route.points).left, 1500));
  let w = applyFix(w0, fix(300, 40, T), T);
  check("on the route: no question", !w.question && w.offSince === null && w.trail.length === 1);
  w = applyFix(w, fix(400, 200, T + 1000), T + 1000);
  check("one location beside the route is not enough", !w.question && w.offSince === T + 1000);
  check("back in time: forgotten", applyFix(w, fix(420, 0, T + 5000), T + 5000).offSince === null);
  w = applyFix(w, fix(400, 210, T + 17_000), T + 17_000);
  check("15 seconds beside the route: asks", w.question?.why === "route" && statusOf(w, T + 18_000) === "OFF_ROUTE");
  check("a minute without an answer warns the followers", statusOf(w, T + 77_000) === "NO_ANSWER");
  check("back on the route within a minute: question goes", applyFix(w, fix(420, 0, T + 40_000), T + 40_000).question === null);
  check("after the warning only an answer ends it", applyFix(w, fix(420, 0, T + 90_000), T + 90_000).question?.why === "route");
  const ok = applyAnswer(w, "okay", T + 20_000);
  check("I am okay: quiet for 5 minutes, then asks again", !applyFix(ok, fix(400, 220, T + 100_000), T + 100_000).question && applyFix(ok, fix(400, 230, T + 330_000), T + 330_000).question?.why === "route");
  check("a rough location is not judged", !applyFix({ ...walk(), offSince: T }, fix(400, 900, T + 60_000, 400), T + 60_000).question);
  const end = applyFix(walk(), fix(1000, 450, T), T);
  check("near the destination: asks once", end.question?.why === "arrive" && statusOf(end, T + 999_000) === "WALKING" && !applyFix(applyAnswer(end, "not-yet", T), fix(1000, 460, T + 1000), T + 1000).question);
  check("the timer asks at its end, not before", !applyTick(walk(), T + 30 * 60_000 - 1).question && applyTick(walk(), T + 30 * 60_000).question?.why === "late");
  check("the timer replaces the arrival question", applyTick(end, T + 31 * 60_000).question?.why === "late");
  const late = applyTick(walk(), T + 40 * 60_000);
  const longer = applyAnswer(late, "longer", T + 40 * 60_000);
  check("10 more minutes count from now", longer.eta === T + 50 * 60_000 && !longer.question && !applyTick(longer, T + 45 * 60_000).question);
  check("late, then no answer", statusOf(late, T + 40 * 60_000) === "LATE" && statusOf(late, T + 41 * 60_000) === "NO_ANSWER");
  check("SOS comes first, until safe again", statusOf({ ...late, sos: true }, T) === "SOS" && statusOf(applyAnswer({ ...walk(), sos: true }, "safe", T), T) === "WALKING");
  const over: Walk = { ...w, ended: { how: "ARRIVED", at: T, told: false } };
  const last = JSON.stringify(viewOf(over, T));
  check("after the walk no location is shared", viewOf(over, T).status === "ARRIVED" && !/pos|trail|route|dest|76\./.test(last), last);
  check("an ended walk does not change", applyFix(over, fix(0, 900, T), T) === over && applyTick(over, T * 2) === over);
  const line = straightRoute(fix(0, 0, T), fix(2000, 0, T));
  check("straight line: longer time, wider limit", near(line.metres, 2000) && line.seconds > 1600 && offLimit(line, 0) === 700, `${line.metres} ${line.seconds}`);
  check("suggested minutes", suggestMinutes(1200) === 25 && suggestMinutes(10) === 5 && suggestMinutes(1e9) === 360);
  const many = Array.from({ length: 200 }, (_, i) => at(i * 5, i % 2)) as Point[];
  check("a route is thinned without losing corners", thinOut(many).length === 2 && thinOut([...many, at(995, 300)]).length === 3);
  check("clock", clock(65_000) === "01:05" && clock(3_725_000) === "1:02:05" && clock(-5) === "00:00");
}

async function api() {
  const call = (path: string, method: string, json?: unknown, headers: Record<string, string> = {}) => fetch(BASE + path, { method, headers: { "content-type": "application/json", ...headers }, body: json === undefined ? undefined : JSON.stringify(json) });
  const key = newWalkKey();
  const w = { ...walk(), pos: fix(10, 0, T), to: "Lulu മാൾ" };
  const data = await seal(key, viewOf(w, T));
  const back = await unseal<WalkView>(key, data);
  check("encrypted and read again", back.to === w.to && back.pos?.lat === w.pos.lat);
  check("another key cannot read it", await unseal(newWalkKey(), data).then(() => false, () => true));
  check("changed text is refused", await unseal(key, data.slice(0, -3) + (data.endsWith("AAA") ? "BBB" : "AAA")).then(() => false, () => true));
  const made = await call("/api/walk", "POST", { data });
  const { id, token } = (await made.json()) as { id: string; token: string };
  check("a walk is created", made.status === 201 && /^[\w-]{22}$/.test(id) && /^[\w-]{22}$/.test(token));
  const link = walkLink(BASE, { id, key });
  check("the link holds id and key after #", readWalkLink(new URL(link).hash)?.key === key && !new URL(link).pathname.includes(id) && readWalkLink("#x.y") === null);
  const row = await db.liveWalk.findUniqueOrThrow({ where: { id } });
  check("the database holds neither text, key nor token", !JSON.stringify(row).includes("Lulu") && !JSON.stringify(row).includes(key) && !JSON.stringify(row).includes(token) && row.expiresAt.getTime() > Date.now() + 5 * 3_600_000);
  const got = await call(`/api/walk/${id}`, "GET");
  const seen = (await got.json()) as { data: string; ended: boolean; age: number };
  check("followers get it, without the token", got.status === 200 && seen.data === data && !seen.ended && seen.age >= 0 && seen.age < 20_000 && !("token" in seen) && got.headers.get("cache-control") === "no-store");
  check("a wrong token cannot change it", (await call(`/api/walk/${id}`, "PUT", { token: newWalkKey(), data })).status === 404);
  check("another site cannot change it", (await call(`/api/walk/${id}`, "PUT", { token, data }, { origin: "https://evil.example" })).status === 403);
  check("bad data is refused", (await call("/api/walk", "POST", { data: "x".repeat(70_000) })).status === 400 && (await call("/api/walk", "POST", { data: "<b>" })).status === 400);
  const two = await seal(key, viewOf({ ...w, sos: true }, T));
  check("the phone can change it", (await call(`/api/walk/${id}`, "PUT", { token, data: two })).status === 200 && ((await (await call(`/api/walk/${id}`, "GET")).json()) as { data: string }).data === two);
  check("ending works once", (await call(`/api/walk/${id}`, "PUT", { token, data, ended: true })).status === 200 && (await call(`/api/walk/${id}`, "PUT", { token, data })).status === 404);
  await db.liveWalk.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  check("an expired walk is gone and deleted", (await call(`/api/walk/${id}`, "GET")).status === 404 && (await db.liveWalk.count({ where: { id } })) === 0);
  check("unknown walks are not found", (await call("/api/walk/nope", "GET")).status === 404);
  const from = { lat: 9.9816, lng: 76.2999 };
  check("too far to walk", (await call("/api/directions", "POST", { from, to: { lat: 10.6, lng: 76.3 } })).status === 400);
  check("bad places are refused", (await call("/api/directions", "POST", { from, to: { lat: 900, lng: 0 } })).status === 400);
  const way = (await (await call("/api/directions", "POST", { from, to: { lat: 9.9939, lng: 76.2985 } })).json()) as { route: Walk["route"] | null };
  check("a walking route from the route service", way.route && way.route.points.length > 5 && way.route.metres > 1000 && way.route.seconds > 600, way.route && `${way.route.metres} m, ${way.route.points.length} points`);
  const [page, live] = await Promise.all([fetch(`${BASE}/walk`), fetch(`${BASE}/walk/live`)]);
  const html = await live.text();
  check("the pages open, the live page is not for search engines", page.status === 200 && live.status === 200 && /noindex/.test(html) && /no-referrer/.test(html));
}

async function main() {
  rules();
  await api();
  await db.$disconnect();
  console.log(failed ? `${failed} check(s) FAILED` : "All checks passed");
  process.exit(failed ? 1 : 0);
}
void main();