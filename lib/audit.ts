import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

/**
 * Append-only audit log (Section 9 rule 7, FR-33). This module only ever
 * creates rows; no code path updates or deletes AuditLog entries.
 */
export type AuditTarget = "REPORT" | "COMMENT" | "FLAG" | "ALERT" | "AREA" | "CATEGORY" | "TIP" | "USER" | "REFERRAL" | "SETTING" | "INSIGHT" | "SOS";

export interface AuditEntry {
  actorId: string | null;
  action: string;
  targetType: AuditTarget;
  targetId?: string | null;
  details?: Record<string, unknown>;
}

function data(e: AuditEntry): Prisma.AuditLogUncheckedCreateInput {
  return {
    actorId: e.actorId,
    action: e.action,
    targetType: e.targetType,
    targetId: e.targetId ?? null,
    details: JSON.stringify(e.details ?? {}),
  };
}

/** For use inside db.$transaction([...]) so the change and its audit entry commit together. */
export function auditOp(e: AuditEntry) {
  return db.auditLog.create({ data: data(e) });
}

/** For interactive transactions: db.$transaction(async (tx) => { ...; await auditIn(tx, {...}) }). */
export function auditIn(tx: Prisma.TransactionClient, e: AuditEntry) {
  return tx.auditLog.create({ data: data(e) });
}

export async function audit(e: AuditEntry) {
  await db.auditLog.create({ data: data(e) });
}
