// SOS alerts, trusted accounts and walk links. Test databases only: npx tsx scripts/smoke-sos.ts http://localhost:3000
import { PrismaClient } from "@prisma/client";

const BASE = process.argv[2] ?? "http://localhost:3000";
if (!/^http:\/\/localhost/.test(BASE) || !(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
const db = new PrismaClient();
let failed = 0;
const check = (name: string, ok: unknown, info: unknown = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : ` ${String(info)}`}`);
};
type Body = Record<string, unknown> & { alerts?: View[]; alert?: View; contacts?: { id: string; label: string }[]; chosenBy?: { id: string; label: string }[]; found?: string[]; items?: { title: string; href: string }[]; contact?: { id: string } };
interface View {
  id: string;
  status: string;
  person: { name: string; phone: string | null; email?: string } | null;
  spot: { lat: number; lng: number } | null;
  area: string | null;
  handledBy: string | null;
}
async function call(path: string, method = "GET", json?: unknown, cookie = "", headers: Record<string, string> = {}) {
  const res = await fetch(BASE + path, { method, redirect: "manual", headers: { "content-type": "application/json", origin: BASE, cookie, ...headers }, body: json === undefined ? undefined : JSON.stringify(json) });
  const text = await res.text();
  let body: Body = {};
  try {
    body = JSON.parse(text) as Body;
  } catch {
    /* a page */
  }
  return { status: res.status, body, text, cookie: /cwk_session=[^;]+/.exec(res.headers.get("set-cookie") ?? "")?.[0] ?? "" };
}
const login = async (who: string) => (await call("/api/auth/login", "POST", { email: `${who}@demo.local`, password: `${who}123` })).cookie;
const register = async (n: number) => (await call("/api/auth/register", "POST", { name: `Test Person ${n}`, email: `person${n}@test.local`, password: "test-password-1" }, "", { "x-forwarded-for": `10.0.0.${n}` })).cookie;

async function main() {
  const [admin, police, citizen] = await Promise.all([login("admin"), login("police"), login("citizen")]);
  const [friend, stranger] = [await register(1), await register(2)];
  check("all test accounts are signed in", [admin, police, citizen, friend, stranger].every(Boolean));
  const spot = { lat: 9.9971, lng: 76.2999, acc: 12 };

  // Trusted accounts
  check("contacts need a login", (await call("/api/me/contacts")).status === 401);
  const alias = (await db.user.findUniqueOrThrow({ where: { email: "person1@test.local" } })).alias;
  const byNick = await call(`/api/me/contacts?q=${encodeURIComponent(alias.slice(0, 6))}`, "GET", undefined, citizen);
  check("found by a part of the nickname, without email or id", byNick.body.found?.includes(alias) && !/@|"id"/.test(byNick.text), byNick.text);
  const byMail = await call("/api/me/contacts?q=PERSON1@test.local", "GET", undefined, citizen);
  check("found by the full email, without the nickname", JSON.stringify(byMail.body.found) === '["person1@test.local"]', byMail.text);
  check("a part of an email finds nothing", (await call("/api/me/contacts?q=person1@test", "GET", undefined, citizen)).body.found?.length === 0);
  check("staff and yourself are not offered", (await Promise.all(["admin", "citizen"].map((w) => call(`/api/me/contacts?q=${w}@demo.local`, "GET", undefined, citizen)))).every((r) => r.body.found?.length === 0));
  const added = await call("/api/me/contacts", "POST", { label: "person1@test.local" }, citizen);
  check("a contact is added", added.status === 201 && added.body.contact, added.text);
  check("not twice", (await call("/api/me/contacts", "POST", { label: "person1@test.local" }, citizen)).status === 409);
  check("an unknown account cannot be added", (await call("/api/me/contacts", "POST", { label: "nobody@test.local" }, citizen)).status === 404);
  check("another website cannot add one", (await call("/api/me/contacts", "POST", { label: alias }, citizen, { origin: "https://evil.test" })).status === 403);
  const seenBy = (await call("/api/me/contacts", "GET", undefined, friend)).body.chosenBy;
  check("the chosen person sees who chose them", seenBy?.length === 1 && seenBy[0]!.label.length > 1, JSON.stringify(seenBy));

  // Phone number
  check("a wrong phone number is refused", (await call("/api/me/phone", "PUT", { phone: "12345" }, citizen)).status === 400);
  check("a phone number is saved with its country code", (await call("/api/me/phone", "PUT", { phone: "098470 12345" }, citizen)).status === 200 && (await db.user.findUniqueOrThrow({ where: { email: "citizen@demo.local" } })).phone === "919847012345");

  // SOS with an account: nothing is asked
  const sent = await call("/api/sos", "POST", {}, citizen);
  const { id, token } = sent.body as { id: string; token: string };
  check("SOS works without any details", sent.status === 201 && /^[\w-]{22}$/.test(id) && sent.body.signedIn === true, sent.text);
  const mine = async (cookie: string) => (await call("/api/sos", "GET", undefined, cookie)).body.alerts?.find((a) => a.id === id);
  const first = await mine(admin);
  check("admin sees who it is at once", first?.status === "OPEN" && first.person?.email === "citizen@demo.local" && first.person.phone === "919847012345" && first.spot === null, JSON.stringify(first));
  check("the token is stored only as a hash", (await db.sosAlert.findUniqueOrThrow({ where: { id } })).tokenHash !== token);
  check("the location follows", (await call(`/api/sos/${id}`, "PUT", { token, spot })).status === 200);
  const second = await mine(police);
  check("police see the person and the location", second?.person?.name && second.spot?.lat === spot.lat && second.spot.lng === spot.lng && second.area === "Kaloor", JSON.stringify(second));
  check("a wrong token changes nothing", (await call(`/api/sos/${id}`, "PUT", { token: "x".repeat(22), cancel: true })).status === 404 && (await mine(admin))?.status === "OPEN");
  check("a wrong location is refused", (await call(`/api/sos/${id}`, "PUT", { token, spot: { lat: 900, lng: 0, acc: 1 } })).status === 400);

  // Who may see it
  const forFriend = await call(`/api/sos/${id}`, "GET", undefined, friend);
  check("the trusted account sees it, without the email", forFriend.status === 200 && forFriend.body.alert?.spot?.lat === spot.lat && !forFriend.text.includes("citizen@demo.local"), forFriend.text);
  check("other accounts and guests do not", (await call(`/api/sos/${id}`, "GET", undefined, stranger)).status === 404 && (await call(`/api/sos/${id}`)).status === 401);
  check("citizens cannot list or answer alerts", (await call("/api/sos", "GET", undefined, friend)).status === 403 && (await call(`/api/sos/${id}`, "PATCH", { action: "respond" }, friend)).status === 403);
  const bell = async (cookie: string) => (await call("/api/notifications", "GET", undefined, cookie)).body.items?.some((i) => i.href === `/sos/${id}`);
  check("it is in the bell of staff and the trusted account only", (await bell(admin)) && (await bell(police)) && (await bell(friend)) && !(await bell(stranger)) && !(await bell("")));

  // Staff answer
  check("police respond", (await call(`/api/sos/${id}`, "PATCH", { action: "respond" }, police)).status === 200 && (await mine(admin))?.status === "RESPONDING");
  check("only one can take it", (await call(`/api/sos/${id}`, "PATCH", { action: "respond" }, admin)).status === 409);
  const news = await call(`/api/sos/${id}`, "PUT", { token, spot });
  check("the person learns that somebody responds", news.body.status === "RESPONDING", news.text);
  check("pressing again within a minute does not ring again", (await call(`/api/sos/${id}`, "PUT", { token, again: true })).body.status === "RESPONDING");
  await db.sosAlert.update({ where: { id }, data: { notifiedAt: new Date(Date.now() - 90_000) } });
  check("later it does", (await call(`/api/sos/${id}`, "PUT", { token, again: true })).body.status === "OPEN");
  check("the person ends it", (await call(`/api/sos/${id}`, "PUT", { token, cancel: true })).status === 200 && (await mine(admin)) === undefined && (await call(`/api/sos/${id}`, "GET", undefined, friend)).body.alert?.status === "CANCELLED");
  check("after that it cannot change", (await call(`/api/sos/${id}`, "PUT", { token, spot })).status === 404);
  check("staff actions are in the activity log", (await db.auditLog.count({ where: { targetType: "SOS", targetId: id } })) === 1);

  // Guests, limits, old rows
  const guest = await call("/api/sos", "POST", { spot }, "", { "x-forwarded-for": "10.9.9.9" });
  const guestId = String(guest.body.id);
  check("SOS works without a login too", guest.status === 201 && guest.body.signedIn === false && (await call(`/api/sos/${guestId}`, "GET", undefined, admin)).body.alert?.person === null);
  check("staff can close it", (await call(`/api/sos/${guestId}`, "PATCH", { action: "close" }, admin)).status === 200);
  check("another website cannot press SOS", (await call("/api/sos", "POST", {}, citizen, { origin: "https://evil.test" })).status === 403);
  const many = await Promise.all(Array.from({ length: 6 }, () => call("/api/sos", "POST", {}, "", { "x-forwarded-for": "10.9.9.9" })));
  check("a guest cannot flood the staff", many.some((r) => r.status === 429));
  await db.sosAlert.update({ where: { id: guestId }, data: { createdAt: new Date(Date.now() - 31 * 86_400_000) } });
  await call("/api/sos", "POST", {}, citizen);
  check("alerts are deleted after 30 days", (await db.sosAlert.count({ where: { id: guestId } })) === 0);

  // Live walk links
  const link = `${"a".repeat(22)}.${"b".repeat(22)}`;
  const own = (await call("/api/me/contacts", "GET", undefined, citizen)).body.contacts![0]!.id;
  const walkBell = async (cookie: string) => (await call("/api/notifications", "GET", undefined, cookie)).body.items?.filter((i) => i.href === `/walk/live#${link}`).length;
  check("a walk link reaches the chosen account", (await call("/api/me/walk", "POST", { link, contacts: [own] }, citizen)).body.sent === 1 && (await walkBell(friend)) === 1 && (await walkBell(stranger)) === 0);
  check("sent again it shows once", (await call("/api/me/walk", "POST", { link, contacts: [own] }, citizen)).body.sent === 1 && (await walkBell(friend)) === 1);
  check("nobody can send through another person's list", (await call("/api/me/walk", "POST", { link, contacts: [own] }, stranger)).body.sent === 0);
  check("only live links are accepted", (await call("/api/me/walk", "POST", { link: "https://evil.test", contacts: [own] }, citizen)).status === 400);

  // Leaving a list
  check("strangers cannot remove a contact", (await call(`/api/me/contacts/${own}`, "DELETE", undefined, stranger)).status === 404);
  check("the chosen person can leave", (await call(`/api/me/contacts/${own}`, "DELETE", undefined, friend)).status === 200 && (await call("/api/me/contacts", "GET", undefined, citizen)).body.contacts?.length === 0);
  check("and cannot be added again, by email or nickname", (await call("/api/me/contacts", "POST", { label: "person1@test.local" }, citizen)).status === 404 && (await call("/api/me/contacts", "POST", { label: alias }, citizen)).status === 404);

  // Pages
  check("the SOS page is for staff", (await call("/sos", "GET", undefined, admin)).text.includes("SOS alerts") && !(await call("/sos", "GET", undefined, citizen)).text.includes("People who pressed the SOS button"));
}

main()
  .catch((e) => {
    failed++;
    console.log("FAIL  stopped", e);
  })
  .finally(async () => {
    await db.$disconnect();
    console.log(failed ? `${failed} check(s) FAILED` : "All checks passed");
    process.exit(failed ? 1 : 0);
  });
