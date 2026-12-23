// Auth & role-access smoke test. Run against a running server:
//   node scripts/smoke-auth.mjs [baseUrl]      (default http://localhost:3000)
// Uses the seeded demo accounts. Creates one throwaway citizen account.
const BASE = process.argv[2] ?? "http://localhost:3000";
let failures = 0;

function check(name, cond, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!cond) failures++;
}

async function req(path, { cookie, method = "GET", json, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    redirect: "manual",
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(json ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: json ? JSON.stringify(json) : undefined,
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  const setCookie = res.headers.get("set-cookie") ?? "";
  return { status: res.status, location: res.headers.get("location"), body, setCookie };
}

async function login(email, password) {
  const r = await req("/api/auth/login", { method: "POST", json: { email, password } });
  const m = r.setCookie.match(/cwk_session=([^;]*)/);
  return { r, cookie: m ? `cwk_session=${m[1]}` : null };
}

// 1. Anonymous visitor
for (const p of ["/admin", "/police", "/profile"]) {
  const r = await req(p);
  check(`anon ${p} -> redirect to login`, r.status === 307 && r.location?.includes("/login?next="), `${r.status} ${r.location}`);
}
for (const p of ["/api/admin/queue", "/api/police/referrals", "/api/me/reports"]) {
  const r = await req(p);
  check(`anon ${p} -> 401`, r.status === 401, String(r.status));
}
for (const p of ["/", "/login", "/register"]) {
  const r = await req(p);
  check(`anon ${p} -> 200`, r.status === 200, String(r.status));
}
{
  const r = await req("/api/auth/me");
  check("anon /api/auth/me -> user null", r.status === 200 && r.body.user === null);
}

// 2. Each role
const matrix = {
  "citizen@demo.local:citizen123": { "/profile": 200, "/admin": 403, "/police": 403, "/api/me/reports": 200, "/api/admin/queue": 403, "/api/police/referrals": 403 },
  "admin@demo.local:admin123": { "/profile": 200, "/admin": 200, "/police": 403, "/api/police/referrals": 403 },
  "police@demo.local:police123": { "/profile": 200, "/police": 200, "/admin": 403, "/api/admin/queue": 403 },
};
for (const [cred, expectations] of Object.entries(matrix)) {
  const [email, password] = cred.split(":");
  const { r, cookie } = await login(email, password);
  check(`login ${email}`, r.status === 200 && !!cookie, `${r.status} role=${r.body?.user?.role}`);
  check(`  cookie is HttpOnly + SameSite=Lax`, /HttpOnly/i.test(r.setCookie) && /SameSite=Lax/i.test(r.setCookie));
  for (const [path, expected] of Object.entries(expectations)) {
    const res = await req(path, { cookie });
    check(`  ${email.split("@")[0]} ${path} -> ${expected}`, res.status === expected, String(res.status));
  }
  if (email.startsWith("citizen")) {
    const res = await req("/api/me/reports", { cookie });
    const leaks = JSON.stringify(res.body).match(/optionalContact|aiRiskLevel|passwordHash/);
    check("  my reports list returned without internal fields", Array.isArray(res.body.reports) && res.body.reports.length >= 3 && !leaks, `${res.body.reports?.length} reports`);
    const forbiddenHtml = await req("/admin", { cookie });
    check("  403 page body says Access denied", typeof forbiddenHtml.body === "string" && forbiddenHtml.body.includes("Access denied"));
  }
}

// 3. Bad credentials and validation
{
  const r = await req("/api/auth/login", { method: "POST", json: { email: "citizen@demo.local", password: "wrong-password" } });
  check("wrong password -> 401 generic message", r.status === 401 && r.body.error === "Invalid email or password.");
  const u = await req("/api/auth/login", { method: "POST", json: { email: "nobody@demo.local", password: "whatever1" } });
  check("unknown email -> same 401 message", u.status === 401 && u.body.error === "Invalid email or password.");
  const v = await req("/api/auth/register", { method: "POST", json: { name: "A", email: "not-an-email", password: "short" } });
  check("register validation -> 400 with fieldErrors", v.status === 400 && v.body.fieldErrors?.email && v.body.fieldErrors?.password && v.body.fieldErrors?.name);
}

// 4. Register -> session -> profile edit -> logout revokes session
{
  const email = `smoke-${Date.now()}@demo.local`;
  const r = await req("/api/auth/register", { method: "POST", json: { name: "Smoke Tester", email, password: "smoketest123" } });
  const m = r.setCookie.match(/cwk_session=([^;]*)/);
  const cookie = m ? `cwk_session=${m[1]}` : null;
  check("register new citizen -> 201 + alias + USER role", r.status === 201 && /^Citizen-\d{4}$/.test(r.body.user?.alias) && r.body.user?.role === "USER", JSON.stringify(r.body));
  const dup = await req("/api/auth/register", { method: "POST", json: { name: "Smoke Tester", email, password: "smoketest123" } });
  check("duplicate email -> 409", dup.status === 409);
  const me = await req("/api/auth/me", { cookie });
  check("new session is valid", me.body.user?.email === email);
  const patch = await req("/api/me", { method: "PATCH", cookie, json: { name: "Renamed Tester" } });
  check("PATCH /api/me updates private name", patch.status === 200 && patch.body.user.name === "Renamed Tester");
  const adm = await req("/admin", { cookie });
  check("self-registered user cannot open /admin", adm.status === 403);
  const out = await req("/api/auth/logout", { method: "POST", cookie });
  check("logout -> 200", out.status === 200);
  const reuse = await req("/api/auth/me", { cookie });
  check("old cookie no longer valid after logout (revoked server-side)", reuse.body.user === null);
  const prof = await req("/profile", { cookie });
  check("old cookie -> /profile redirects to login", prof.status === 307);
}

// 5. CSRF: cross-site origin rejected
{
  const r = await req("/api/auth/login", { method: "POST", json: { email: "citizen@demo.local", password: "citizen123" }, headers: { origin: "http://evil.example" } });
  check("cross-origin POST blocked -> 403", r.status === 403, String(r.status));
  const s = await req("/api/auth/login", { method: "POST", json: { email: "citizen@demo.local", password: "citizen123" }, headers: { "sec-fetch-site": "cross-site" } });
  check("Sec-Fetch-Site: cross-site blocked -> 403", s.status === 403, String(s.status));
}

// 6. Rate limit (last: it locks this IP out of login for 15 minutes on this server process)
if (process.argv.includes("--rate-limit")) {
  let last = 0;
  // A different forged X-Forwarded-For on every attempt: the per-account limit must still trigger.
  for (let i = 0; i < 12; i++) {
    last = (await req("/api/auth/login", { method: "POST", json: { email: "target@demo.local", password: "wrongpass1" }, headers: { "x-forwarded-for": `203.0.113.${i + 1}` } })).status;
  }
  check("login rate limit holds even with rotating forged IPs -> 429", last === 429, String(last));
}

console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
process.exitCode = failures ? 1 : 0;
