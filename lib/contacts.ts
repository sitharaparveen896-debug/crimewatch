import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/session";
import { emailSchema } from "@/lib/validation";

/**
 * Trusted contacts among the CrimeWatch accounts. They are found by nickname, which
 * is public, or by the full email address. An email search never shows the nickname
 * and the other way round, because posts under a nickname are anonymous.
 */
export const MAX_ACCOUNT_CONTACTS = 5;
const WALK_MS = 12 * 3_600_000;

export interface AccountContact {
  id: string;
  label: string;
}
export type AddResult = { contact: AccountContact } | { error: string; status: number };

const citizens = (me: string): Prisma.UserWhereInput => ({ role: "USER", isActive: true, id: { not: me } });

/** Labels to choose from. Without any id, so two searches cannot be compared. */
export async function searchAccounts(user: SessionUser, q: string): Promise<string[]> {
  if (q.includes("@")) {
    const email = emailSchema.safeParse(q);
    if (!email.success) return [];
    return (await db.user.findFirst({ where: { ...citizens(user.id), email: email.data }, select: { id: true } })) ? [email.data] : [];
  }
  if (q.length < 2) return [];
  const rows = await db.user.findMany({ where: { ...citizens(user.id), alias: { contains: q, mode: "insensitive" } }, orderBy: { alias: "asc" }, take: 8, select: { alias: true } });
  return rows.map((r) => r.alias);
}

export async function listContacts(userId: string) {
  const [contacts, watching] = await Promise.all([
    db.trustedContact.findMany({ where: { ownerId: userId, blocked: false, contact: { isActive: true } }, orderBy: { createdAt: "asc" }, select: { id: true, label: true } }),
    db.trustedContact.findMany({ where: { contactId: userId, blocked: false, owner: { isActive: true } }, distinct: ["ownerId"], orderBy: { createdAt: "asc" }, select: { id: true, owner: { select: { name: true } } } }),
  ]);
  return { contacts, chosenBy: watching.map((w) => ({ id: w.id, label: w.owner.name })) };
}

export async function addContact(user: SessionUser, label: string): Promise<AddResult & { contactId?: string }> {
  const email = label.includes("@") ? emailSchema.safeParse(label) : null;
  const person = email && !email.success ? null : await db.user.findFirst({ where: { ...citizens(user.id), ...(email?.data ? { email: email.data } : { alias: label }) }, select: { id: true, alias: true } });
  const refused = { error: "This account cannot be added.", status: 404 };
  if (!person || (await db.trustedContact.count({ where: { ownerId: user.id, contactId: person.id, blocked: true } }))) return refused;
  if ((await db.trustedContact.count({ where: { ownerId: user.id, blocked: false } })) >= MAX_ACCOUNT_CONTACTS) return { error: "You can choose up to 5 accounts. Remove one first.", status: 400 };
  try {
    const contact = await db.trustedContact.create({ data: { ownerId: user.id, contactId: person.id, label: email?.data ?? person.alias }, select: { id: true, label: true } });
    return { contact, contactId: person.id };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: "This account is already in your list.", status: 409 };
    throw e;
  }
}

/** By the owner: removed. By the chosen person: removed for good. */
export async function removeContact(userId: string, id: string): Promise<boolean> {
  const row = await db.trustedContact.findFirst({ where: { id, OR: [{ ownerId: userId }, { contactId: userId }] }, select: { ownerId: true, contactId: true } });
  if (!row) return false;
  if (row.ownerId === userId) await db.trustedContact.deleteMany({ where: { id, blocked: false } });
  else await db.trustedContact.updateMany({ where: { ownerId: row.ownerId, contactId: userId }, data: { blocked: true } });
  return true;
}

/** Accounts to tell; without `ids` all contacts of the person. */
export async function contactIds(ownerId: string, ids?: string[]): Promise<string[]> {
  const rows = await db.trustedContact.findMany({ where: { ownerId, blocked: false, contact: { isActive: true }, ...(ids && { id: { in: ids } }) }, select: { contactId: true } });
  return [...new Set(rows.map((r) => r.contactId))];
}

/** Puts a live walk link in the bell of the chosen accounts. */
export async function sendWalkLink(user: SessionUser, link: string, ids: string[]): Promise<string[]> {
  const now = Date.now();
  await db.walkNotice.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
  const to = await contactIds(user.id, ids);
  // Sending the same link again renews it instead of showing it twice.
  await db.walkNotice.deleteMany({ where: { link, userId: { in: to } } });
  if (to.length) await db.walkNotice.createMany({ data: to.map((userId) => ({ userId, fromName: user.name, link, expiresAt: new Date(now + WALK_MS) })) });
  return to;
}