import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, type Role } from "@/lib/constants";
import { getUserBySessionToken } from "@/lib/session";

/**
 * Network-boundary access control (FR-04). Runs on the Node.js runtime, so it
 * validates the session against the database, not just cookie presence.
 * Pages and Route Handlers re-check permissions themselves (defence in depth).
 *
 *   no valid session -> pages: redirect to /login?next=…   APIs: 401 JSON
 *   wrong role       -> pages: 403 "forbidden" page         APIs: 403 JSON
 */
const RULES: { prefix: string; roles: Role[] | "any" }[] = [
  { prefix: "/api/admin", roles: ["ADMIN"] },
  { prefix: "/api/police", roles: ["POLICE"] },
  { prefix: "/api/me", roles: "any" },
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/police", roles: ["POLICE"] },
  { prefix: "/profile", roles: "any" },
  { prefix: "/my-reports", roles: "any" },
];

/**
 * NextResponse.rewrite() does not carry a custom status for page renders,
 * so render /forbidden (not covered by the matcher) and return it as a
 * real HTTP 403. The cookie is forwarded so the header shows the user menu.
 */
async function forbiddenPage(req: NextRequest): Promise<Response> {
  const headers = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
  try {
    const page = await fetch(new URL("/forbidden", req.url), {
      headers: { cookie: req.headers.get("cookie") ?? "" },
      cache: "no-store",
    });
    return new NextResponse(await page.text(), { status: 403, headers });
  } catch {
    return new NextResponse("<h1>403 — Access denied</h1>", { status: 403, headers });
  }
}

function matches(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const rule = RULES.find((r) => matches(pathname, r.prefix));
  if (!rule) return NextResponse.next();

  const isApi = pathname.startsWith("/api/");
  const user = await getUserBySessionToken(req.cookies.get(SESSION_COOKIE)?.value);

  if (!user) {
    if (isApi) return NextResponse.json({ error: "Please log in to continue." }, { status: 401 });
    const login = new URL("/login", req.url);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }

  if (rule.roles !== "any" && !rule.roles.includes(user.role)) {
    if (isApi) return NextResponse.json({ error: "You do not have permission to do this." }, { status: 403 });
    return forbiddenPage(req);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/police/:path*",
    "/profile/:path*",
    "/my-reports/:path*",
    "/api/admin/:path*",
    "/api/police/:path*",
    "/api/me/:path*",
  ],
};
