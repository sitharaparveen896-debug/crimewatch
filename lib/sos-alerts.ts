import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { nearestArea } from "@/lib/pin";
import { hashToken, type SessionUser } from "@/lib/session";
import type { SosStatus, SosView } from "@/lib/sos-alert";

/**
 * SOS alerts. Pressing SOS creates one straight away with whatever is known; the
 * location follows as soon as the phone has it. Staff see all of them, trusted
 * contacts only those of the person who chose them.
 */
const DAY = 86_400_000;
const KEEP_MS = 30 * DAY;
const CONTACT_MS = 1 * DAY;
/** Pressing again rings again, but not more often than this. */
const AGAIN_MS = 60_000;

export interface Spot {
  lat: number;
  lng: number;
  acc: number;
}
const newId = () => randomBytes(16).toString("base64url");
const place = (s: Spot) => ({ lat: s.lat, lng: s.lng, accuracy: Math.round(s.acc), locatedAt: new Date() });

export async function createSos(userId: string | null, spot?: Spot) {
  await db.sosAlert.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_MS) } } });
  const id = newId();
  const token = newId();
  await db.sosAlert.create({ data: { id, tokenHash: hashToken(token), userId, ...(spot && place(spot)) } });
  return { id, token };
}

/** News from the phone that sent the alert. Null when it is over or the token is wrong. */
export async function updateSos(id: string, token: string, news: { spot?: Spot; again?: boolean; cancel?: boolean }): Promise<{ status: SosStatus; ring: boolean } | null> {
  const row = await db.sosAlert.findFirst({ where: { id, tokenHash: hashToken(token), status: { in: ["OPEN", "RESPONDING"] } }, select: { status: true, lat: true, notifiedAt: true } });
  if (!row) return null;
  const again = Boolean(news.again) && Date.now() - row.notifiedAt.getTime() > AGAIN_MS;
  const status: SosStatus = news.cancel ? "CANCELLED" : again ? "OPEN" : (row.status as SosStatus);
  // The first location is worth a second notification: the alert itself may have come without it.
  const ring = !news.cancel && (again || (news.spot !== undefined && row.lat === null));
  const { count } = await db.sosAlert.updateMany({ where: { id, status: row.status }, data: { status, ...(news.spot && place(news.spot)), ...(ring && { notifiedAt: new Date() }) } });
  return count ? { status, ring } : null;
}

const select = {
  id: true,
  status: true,
  lat: true,
  lng: true,
  accuracy: true,
  locatedAt: true,
  createdAt: true,
  notifiedAt: true,
  user: { select: { name: true, email: true, phone: true } },
  handledBy: { select: { role: true, name: true } },
} satisfies Prisma.SosAlertSelect;
type Row = Prisma.SosAlertGetPayload<{ select: typeof select }>;

async function toViews(rows: Row[], staff: boolean): Promise<SosView[]> {
  if (!rows.length) return [];
  const areas = (await db.area.findMany({ where: { isActive: true }, select: { name: true, latitude: true, longitude: true } })).map((a) => ({ name: a.name, lat: a.latitude, lng: a.longitude }));
  return rows.map((r) => {
    const spot = r.lat !== null && r.lng !== null ? { lat: r.lat, lng: r.lng, metres: r.accuracy ?? 0, at: (r.locatedAt ?? r.createdAt).toISOString() } : null;
    return {
      id: r.id,
      status: r.status as SosStatus,
      person: r.user && { name: r.user.name, phone: r.user.phone, ...(staff && { email: r.user.email }) },
      spot,
      area: spot && (nearestArea(areas, spot)?.name ?? null),
      at: r.createdAt.toISOString(),
      rang: r.notifiedAt.toISOString(),
      handledBy: r.handledBy && (staff ? r.handledBy.name : r.handledBy.role === "POLICE" ? "Police" : "Admin"),
    };
  });
}

/** For staff: what is still open, or also the finished ones. */
export async function listSos(all: boolean): Promise<SosView[]> {
  return toViews(await db.sosAlert.findMany({ where: all ? {} : { status: { in: ["OPEN", "RESPONDING"] } }, orderBy: { createdAt: "desc" }, take: all ? 50 : 20, select }), true);
}

const isStaff = (u: SessionUser) => u.role === "ADMIN" || u.role === "POLICE";
const sentToMe = (userId: string): Prisma.SosAlertWhereInput => ({
  createdAt: { gt: new Date(Date.now() - CONTACT_MS) },
  user: { contacts: { some: { contactId: userId, blocked: false } } },
});

/** Null when it does not exist or is not meant for this person. */
export async function readSos(id: string, user: SessionUser): Promise<SosView | null> {
  const row = await db.sosAlert.findFirst({ where: { id, ...(isStaff(user) ? {} : sentToMe(user.id)) }, select });
  return row ? (await toViews([row], isStaff(user)))[0]! : null;
}

/** SOS alerts of people who chose this account as a contact, for the bell. */
export async function sosForContact(userId: string): Promise<SosView[]> {
  return toViews(await db.sosAlert.findMany({ where: sentToMe(userId), orderBy: { createdAt: "desc" }, take: 5, select }), false);
}

export async function handleSos(id: string, actorId: string, action: "respond" | "close"): Promise<boolean> {
  const { count } = await db.sosAlert.updateMany({
    where: { id, status: { in: action === "respond" ? ["OPEN"] : ["OPEN", "RESPONDING"] } },
    data: { status: action === "respond" ? "RESPONDING" : "CLOSED", handledById: actorId },
  });
  if (count) await audit({ actorId, action: action === "respond" ? "SOS_RESPONDING" : "SOS_CLOSED", targetType: "SOS", targetId: id });
  return count === 1;
}