// Push notification checks. Test databases only: npx tsx scripts/smoke-push.ts http://localhost:3000
import { createDecipheriv, createECDH, hkdfSync, randomBytes, verify, createPublicKey } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { areValidKeys, encryptPush, isPushEndpoint, vapidHeader, vapidKeyFrom } from "../lib/push/webpush";

const BASE = process.argv[2] ?? "http://localhost:3000";
if (!/^http:\/\/localhost/.test(BASE) || !(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
const db = new PrismaClient();
let failed = 0;
const check = (name: string, ok: unknown, info: unknown = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : ` ${String(info)}`}`);
};
async function call(path: string, method = "GET", json?: unknown, cookie = "", origin = BASE) {
  const res = await fetch(BASE + path, { method, headers: { "content-type": "application/json", origin, cookie }, body: json === undefined ? undefined : JSON.stringify(json) });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, body, cookie: /cwk_session=[^;]+/.exec(res.headers.get("set-cookie") ?? "")?.[0] ?? "" };
}
const login = async (who: string) => (await call("/api/auth/login", "POST", { email: `${who}@demo.local`, password: `${who}123` })).cookie;
const until = async (test: () => Promise<boolean>) => {
  for (let i = 0; i < 50; i++) {
    if (await test()) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
};

function newDevice(name: string) {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return { ecdh, auth, sub: { endpoint: `https://fcm.googleapis.com/fcm/send/crimewatch-test-${name}`, keys: { p256dh: ecdh.getPublicKey("base64url"), auth: auth.toString("base64url") } } };
}

async function main() {
  // The worked example in RFC 8291, appendix A.
  const example = encryptPush(
    "When I grow up, I want to be a watermelon",
    { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" },
    { salt: Buffer.from("DGv6ra1nlYgDCS1FRnbzlw", "base64url"), privateKey: Buffer.from("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", "base64url") },
  ).toString("base64url");
  check("encryption matches the example in RFC 8291", example === "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN", example);

  // A browser can read it, also in Malayalam.
  const d = newDevice("read");
  const text = JSON.stringify({ title: "സുരക്ഷാ മുന്നറിയിപ്പ്", body: "x".repeat(400) });
  const m = encryptPush(text, d.sub.keys);
  const salt = m.subarray(0, 16), ours = m.subarray(21, 21 + m[20]), sealed = m.subarray(21 + m[20]);
  const kdf = (s: Buffer, k: Buffer, i: Buffer | string, n: number) => Buffer.from(hkdfSync("sha256", k, s, i, n));
  const ikm = kdf(d.auth, d.ecdh.computeSecret(ours), Buffer.concat([Buffer.from("WebPush: info\0"), d.ecdh.getPublicKey(), ours]), 32);
  const open = createDecipheriv("aes-128-gcm", kdf(salt, ikm, "Content-Encoding: aes128gcm\0", 16), kdf(salt, ikm, "Content-Encoding: nonce\0", 12));
  open.setAuthTag(sealed.subarray(-16));
  const plain = Buffer.concat([open.update(sealed.subarray(0, -16)), open.final()]);
  check("a device can decrypt its message", plain.subarray(0, -1).toString("utf8") === text && plain.at(-1) === 2);

  const key = vapidKeyFrom("local-test-secret-local-test-secret-1234");
  const header = vapidHeader("https://fcm.googleapis.com/fcm/send/abc", key, "https://example.test");
  const [head, claims, signature] = /t=([^,]+)/.exec(header)![1].split(".");
  const pub = Buffer.from(key.publicKey, "base64url");
  const jwk = { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") };
  const c = JSON.parse(Buffer.from(claims, "base64url").toString());
  check("the sender signature is valid", verify("sha256", Buffer.from(`${head}.${claims}`), { key: createPublicKey({ key: jwk, format: "jwk" }), dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")));
  check("the signature names the push service and expires within a day", c.aud === "https://fcm.googleapis.com" && c.exp * 1000 > Date.now() && c.exp * 1000 < Date.now() + 86_400_000);
  check("the same secret gives the same key", vapidKeyFrom("local-test-secret-local-test-secret-1234").publicKey === key.publicKey && vapidKeyFrom("another-secret-another-secret").publicKey !== key.publicKey);

  const good = ["https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://wns2-pn1p.notify.windows.com/w/?token=a", "https://web.push.apple.com/a"];
  const bad = ["http://fcm.googleapis.com/a", "https://localhost/a", "https://127.0.0.1/a", "https://fcm.googleapis.com.evil.test/a", "https://evil.test/fcm.googleapis.com", "https://fcm.googleapis.com:8443/a", "https://u:p@fcm.googleapis.com/a", "https://notify.windows.com.evil.test/", "file:///etc/passwd", "x"];
  check("known push services are accepted", good.every(isPushEndpoint));
  check("any other address is refused", !bad.some(isPushEndpoint), bad.filter(isPushEndpoint));
  check("broken keys are refused", !areValidKeys({ p256dh: Buffer.alloc(65, 4).toString("base64url"), auth: d.sub.keys.auth }) && !areValidKeys({ p256dh: d.sub.keys.p256dh, auth: "short" }));

  // The API
  const served = await call("/api/push");
  check("the site gives its public key", served.status === 200 && Buffer.from(String(served.body.key), "base64url").length === 65, served.status);
  const row = (e: string) => db.pushSubscription.findUnique({ where: { endpoint: e }, include: { session: { include: { user: true } } } });
  const guest = newDevice("guest").sub;
  check("a guest can subscribe", (await call("/api/push", "POST", { ...guest, lang: "ml" })).status === 200);
  const g = await row(guest.endpoint);
  check("a guest device has a language and no login", g?.lang === "ml" && g.sessionId === null);
  check("an address outside the push services is refused", (await call("/api/push", "POST", { ...guest, endpoint: "https://evil.test/x" })).status === 400);
  check("another website cannot subscribe a visitor", (await call("/api/push", "POST", guest, "", "https://evil.test")).status === 403);
  check("an unknown language falls back to English", (await call("/api/push", "POST", { ...newDevice("lang").sub, lang: "xx" })).status === 200 && (await row(newDevice("lang").sub.endpoint))?.lang === "en");

  const citizen = await login("citizen");
  const mine = newDevice("citizen").sub;
  await call("/api/push", "POST", mine, citizen);
  check("a signed-in device is linked to its login", (await row(mine.endpoint))?.session?.user.email === "citizen@demo.local");
  await call("/api/auth/logout", "POST", {}, citizen);
  const after = await row(mine.endpoint);
  check("logging out unlinks the device but keeps safety alerts", after !== null && after.sessionId === null);

  // Alerts are sent once, scheduled ones when they start.
  const admin = await login("admin");
  const soon = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
  const alert = (extra: object) => call("/api/admin/alerts", "POST", { title: "Push test alert", body: "This alert only exists on the test copy.", severity: "INFO", area: "", expiresAt: soon(120), ...extra }, admin);
  const sent = async (id: unknown) => (await db.alert.findUniqueOrThrow({ where: { id: String(id) } })).pushedAt;
  const now = await alert({});
  check("a new alert is sent straight away", now.status === 201 && (await until(async () => (await sent(now.body.id)) !== null)), JSON.stringify(now.body));
  const first = await sent(now.body.id);
  await call("/api/notifications");
  await new Promise((r) => setTimeout(r, 600));
  check("it is never sent twice", (await sent(now.body.id))?.getTime() === first?.getTime());
  const later = await alert({ startsAt: soon(60) });
  await call("/api/notifications");
  await new Promise((r) => setTimeout(r, 600));
  check("a scheduled alert waits", later.status === 201 && (await sent(later.body.id)) === null);
  await db.alert.update({ where: { id: String(later.body.id) }, data: { startsAt: new Date(Date.now() - 1000) } });
  await call("/api/notifications");
  check("a scheduled alert is sent once it starts", await until(async () => (await sent(later.body.id)) !== null));

  check("turning off deletes the device", (await call("/api/push", "DELETE", { endpoint: mine.endpoint })).status === 200 && (await row(mine.endpoint)) === null);
  const sw = await fetch(`${BASE}/sw.js`);
  check("the service worker is served as a script", sw.status === 200 && /javascript/.test(sw.headers.get("content-type") ?? ""));
}

main()
  .catch((e) => {
    failed++;
    console.log("FAIL  stopped", e);
  })
  .finally(async () => {
    await db.$disconnect();
    if (failed) console.log(`${failed} check(s) FAILED`);
    process.exit(failed ? 1 : 0);
  });
