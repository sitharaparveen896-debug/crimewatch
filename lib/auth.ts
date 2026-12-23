import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, type Role } from "@/lib/constants";
import { createSessionRecord, deleteSessionRecord, getUserBySessionToken, type SessionUser } from "@/lib/session";
import { jsonError } from "@/lib/http";

export type { SessionUser };

/** Current user for this request (deduplicated per render). Null when logged out. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return getUserBySessionToken(token);
});

/** Start a session and set the httpOnly cookie (Route Handlers only). */
export async function startSession(userId: string, req: NextRequest): Promise<void> {
  const { token, expiresAt } = await createSessionRecord(userId);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Secure on HTTPS; plain http://localhost and LAN demos still work.
    secure: req.nextUrl.protocol === "https:",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await deleteSessionRecord(token);
  store.delete(SESSION_COOKIE);
}

/**
 * Route Handler guard. Returns the user, or a 401/403 JSON response.
 * Usage:
 *   const auth = await requireApiUser(["ADMIN"]);
 *   if (auth instanceof Response) return auth;
 */
export async function requireApiUser(roles?: Role[]): Promise<SessionUser | Response> {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Please log in to continue.");
  if (roles && !roles.includes(user.role)) return jsonError(403, "You do not have permission to do this.");
  return user;
}
