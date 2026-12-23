import "server-only";
import type { NextRequest } from "next/server";
import { requireApiUser, type SessionUser } from "@/lib/auth";
import { checkSameOrigin, jsonError } from "@/lib/http";
import { ModerationError } from "@/lib/admin/moderation";
import type { Role } from "@/lib/constants";

/**
 * Guard for staff Route Handlers (FR-04): proxy.ts already blocks wrong roles
 * at the network boundary; this re-checks the role in the handler and applies
 * the CSRF origin check to every mutation.
 */
export async function staffGuard(req: NextRequest, roles: Role[]): Promise<SessionUser | Response> {
  if (req.method !== "GET" && req.method !== "HEAD") {
    const csrf = checkSameOrigin(req);
    if (csrf) return csrf;
  }
  return requireApiUser(roles);
}

/** Converts ModerationError (and Prisma unique violations) into JSON errors. */
export function handleError(err: unknown): Response {
  if (err instanceof ModerationError) return jsonError(err.status, err.message, err.extra);
  if (typeof err === "object" && err && "code" in err && (err as { code: string }).code === "P2002") {
    const target = String((err as { meta?: { target?: unknown } }).meta?.target ?? "");
    const field = target.includes("slug") ? "slug" : target.includes("email") ? "email" : target.includes("name") ? "name" : "_";
    return jsonError(409, "That value is already in use.", { fieldErrors: { [field]: "Already in use. Choose another." } });
  }
  throw err;
}
