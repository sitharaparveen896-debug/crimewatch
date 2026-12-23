import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { ROLES, SESSION_TTL_DAYS, type Role } from "@/lib/constants";

/**
 * Session primitives shared by lib/auth (Server Components / Route Handlers)
 * and proxy.ts. No next/headers imports here so the proxy can use it too.
 *
 * The cookie carries a random 256-bit token. Only an HMAC of it (keyed with
 * SESSION_SECRET) is stored, so a copied database cannot be replayed as a
 * cookie, and deleting the row revokes the session (FR-03).
 */

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  alias: string;
  role: Role;
}

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET is missing or too short. Run `npm run setup` or set it in .env.local.");
    }
    return "dev-only-insecure-session-secret";
  }
  return s;
}

export function hashToken(token: string): string {
  return createHmac("sha256", secret()).update(token).digest("hex");
}

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function createSessionRecord(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await db.session.create({ data: { userId, tokenHash: hashToken(token), expiresAt } });
  // Opportunistic cleanup of expired sessions.
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return { token, expiresAt };
}

export async function deleteSessionRecord(token: string): Promise<void> {
  await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

function isRole(r: string): r is Role {
  return (ROLES as readonly string[]).includes(r);
}

export async function getUserBySessionToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token || token.length > 200) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      expiresAt: true,
      user: { select: { id: true, name: true, email: true, alias: true, role: true, isActive: true } },
    },
  });
  if (!session || session.expiresAt < new Date() || !session.user.isActive) return null;
  const { user } = session;
  if (!isRole(user.role)) return null;
  return { id: user.id, name: user.name, email: user.email, alias: user.alias, role: user.role };
}
