import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/session";

/**
 * Shared walks. The server keeps only the newest encrypted state (lib/walk-crypto.ts):
 * no location it could read, no account and no history.
 */
const HOUR = 3_600_000;
/** Without news from the phone, the last state stays this long. */
const QUIET_MS = 6 * HOUR;
const LONGEST_MS = 12 * HOUR;
const AFTER_MS = 1 * HOUR;

export const sealedText = z.string().regex(/^[\w-]+$/, "Invalid data.").min(40).max(60_000);
const newId = () => randomBytes(16).toString("base64url");

export async function createLiveWalk(data: string) {
  const now = Date.now();
  await db.liveWalk.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
  const id = newId();
  const token = newId();
  await db.liveWalk.create({ data: { id, tokenHash: hashToken(token), data, expiresAt: new Date(now + QUIET_MS) } });
  return { id, token };
}

/** False when the walk does not exist, is over, or the token is wrong. */
export async function updateLiveWalk(id: string, token: string, data: string, ended: boolean): Promise<boolean> {
  const now = Date.now();
  const alive = { id, tokenHash: hashToken(token), ended: false, expiresAt: { gt: new Date(now) }, createdAt: { gt: new Date(now - LONGEST_MS) } };
  const { count } = await db.liveWalk.updateMany({ where: alive, data: { data, ended, expiresAt: new Date(now + (ended ? AFTER_MS : QUIET_MS)) } });
  return count === 1;
}

export async function readLiveWalk(id: string) {
  const row = await db.liveWalk.findUnique({ where: { id }, select: { data: true, ended: true, updatedAt: true, expiresAt: true } });
  const now = Date.now();
  if (!row) return null;
  if (row.expiresAt.getTime() <= now) {
    await db.liveWalk.deleteMany({ where: { id } });
    return null;
  }
  // The age, not the time: phones often have a wrong clock.
  return { data: row.data, ended: row.ended, age: Math.max(0, now - row.updatedAt.getTime()) };
}
