import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";

/** Uniform JSON error shape: { error: string } (SRS section 6). */
export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status });
}

/**
 * CSRF defence for cookie-authenticated mutations, on top of SameSite=Lax:
 * reject requests that browsers mark as cross-site, or whose Origin header
 * does not match the host. Non-browser clients (curl) send neither header.
 */
export function checkSameOrigin(req: NextRequest): Response | null {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return jsonError(403, "Cross-site request blocked.");
  }
  const origin = req.headers.get("origin");
  if (origin) {
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      return jsonError(403, "Invalid origin.");
    }
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (host && originHost !== host) return jsonError(403, "Cross-site request blocked.");
  }
  return null;
}

export function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") ?? "local";
}

/** Parse a JSON body with a zod schema; returns data or a 400 response. */
export async function parseJson<T extends z.ZodType>(
  req: NextRequest,
  schema: T,
): Promise<{ data: z.infer<T> } | { response: Response }> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return { response: jsonError(400, "Request body must be valid JSON.") };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "_";
      fieldErrors[key] ??= issue.message;
    }
    return { response: jsonError(400, "Please check the highlighted fields.", { fieldErrors }) };
  }
  return { data: parsed.data };
}
