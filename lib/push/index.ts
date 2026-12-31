import "server-only";
import { contactIds } from "@/lib/contacts";
import { db } from "@/lib/db";
import { nearestArea } from "@/lib/pin";
import type { Prisma } from "@prisma/client";
import type { Role } from "@/lib/constants";
import { translatorFor } from "@/lib/i18n/server";
import { encryptPush, vapidHeader, vapidKeyFrom, type VapidKey } from "@/lib/push/webpush";

/**
 * Push notifications. They show on a locked phone, so they never quote a
 * report: only that something happened, and where. Personal ones go only to
 * devices whose login is still valid. Call these from after(), so nobody waits.
 */
interface Message {
  title: string;
  body: string;
  url: string;
  /** A newer message with the same tag replaces the older one. */
  tag: string;
  urgent?: boolean;
}

let cached: VapidKey | undefined;
export function pushKey(): VapidKey {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) throw new Error("SESSION_SECRET is missing or too short.");
  return (cached ??= vapidKeyFrom(secret));
}

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const SUBJECT = `https://${host ?? "crimewatch.invalid"}`;
const AT_ONCE = 40;

async function send(where: Prisma.PushSubscriptionWhereInput, m: Message): Promise<void> {
  const devices = await db.pushSubscription.findMany({ where, select: { id: true, endpoint: true, p256dh: true, auth: true, lang: true } });
  const gone: string[] = [];
  let failed = 0;
  for (let i = 0; i < devices.length; i += AT_ONCE) {
    await Promise.all(
      devices.slice(i, i + AT_ONCE).map(async (d) => {
        try {
          const t = translatorFor(d.lang);
          const res = await fetch(d.endpoint, {
            method: "POST",
            redirect: "manual",
            signal: AbortSignal.timeout(10_000),
            headers: {
              authorization: vapidHeader(d.endpoint, pushKey(), SUBJECT),
              "content-encoding": "aes128gcm",
              "content-type": "application/octet-stream",
              ttl: "86400",
              urgency: m.urgent ? "high" : "normal",
            },
            body: new Uint8Array(encryptPush(JSON.stringify({ title: t(m.title), body: t(m.body), url: m.url, tag: m.tag }), d)),
          });
          if (res.status === 404 || res.status === 410) gone.push(d.id);
          else if (!res.ok) failed++;
        } catch {
          failed++;
        }
      }),
    );
  }
  // The browser removed the permission or was uninstalled.
  if (gone.length) await db.pushSubscription.deleteMany({ where: { id: { in: gone } } });
  if (failed) console.error(`push: ${failed} of ${devices.length} not delivered (${m.tag})`);
}

/** A push must never break the action that caused it. */
async function quietly(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (err) {
    console.error("push failed", err instanceof Error ? err.message : err);
  }
}

const loggedIn = (user: Prisma.UserWhereInput): Prisma.PushSubscriptionWhereInput => ({ session: { expiresAt: { gt: new Date() }, user: { isActive: true, ...user } } });
const toRole = (role: Role) => loggedIn({ role });

/** Sends every alert that has started and was not sent yet, so scheduled alerts go out too. Safe to call often. */
export function pushDueAlerts(): Promise<void> {
  return quietly(async () => {
    const now = new Date();
    const due = await db.alert.findMany({
      where: { pushedAt: null, startsAt: { lte: now }, expiresAt: { gt: now } },
      take: 5,
      select: { id: true, title: true, severity: true, area: { select: { name: true } } },
    });
    for (const a of due) {
      // Whoever sets the time first sends it, so two requests never send it twice.
      const mine = await db.alert.updateMany({ where: { id: a.id, pushedAt: null }, data: { pushedAt: now } });
      if (mine.count) await send({}, { title: `Safety alert: ${a.area?.name ?? "city-wide"}`, body: a.title, url: "/alerts", tag: `alert-${a.id}`, urgent: a.severity !== "INFO" });
    }
  });
}

const DECISION: Record<string, string> = {
  publish: "Your report was published",
  reject: "Your report was not published",
  merge: "Your report was not published",
  request_changes: "Please update your report",
};

/** Tells the signed-in reporter about a decision. Anonymous reports have nobody to tell. */
export function pushDecision(reportId: string, action: string): Promise<void> {
  return quietly(async () => {
    const title = DECISION[action];
    if (!title) return;
    const report = await db.report.findUnique({ where: { id: reportId }, select: { authorId: true } });
    if (!report?.authorId) return;
    await send(loggedIn({ id: report.authorId }), { title, body: "Open CrimeWatch to see the details.", url: action === "publish" ? `/posts/${reportId}` : "/profile", tag: `report-${reportId}` });
  });
}

export function pushNewReport(reportId: string): Promise<void> {
  return quietly(async () => {
    const report = await db.report.findUnique({ where: { id: reportId }, select: { area: { select: { name: true } } } });
    if (report) await send(toRole("ADMIN"), { title: `New report in ${report.area.name}`, body: "A report is waiting for review.", url: `/admin/queue/${reportId}`, tag: `new-${reportId}` });
  });
}

/** SOS: rings on the phones of all staff, and of the accounts the person trusts. */
export function pushSos(id: string): Promise<void> {
  return quietly(async () => {
    const view = await db.sosAlert.findFirst({ where: { id, status: { in: ["OPEN", "RESPONDING"] } }, select: { userId: true, lat: true, lng: true, user: { select: { name: true } } } });
    if (!view) return;
    const areas = await db.area.findMany({ where: { isActive: true }, select: { name: true, latitude: true, longitude: true } });
    const near = view.lat !== null && view.lng !== null ? nearestArea(areas.map((a) => ({ name: a.name, lat: a.latitude, lng: a.longitude })), { lat: view.lat, lng: view.lng }) : null;
    const where = near ? `Near ${near.name}. Open to see the exact location.` : view.lat !== null ? "Open to see the exact location." : "The location is not known yet. Open to follow it.";
    const m = { title: `SOS: ${view.user?.name ?? "Person without an account"}`, body: where, url: `/sos/${id}`, tag: `sos-${id}`, urgent: true };
    const contacts = view.userId ? await contactIds(view.userId) : [];
    await Promise.all([send(loggedIn({ role: { in: ["ADMIN", "POLICE"] } }), m), contacts.length ? send(loggedIn({ id: { in: contacts }, role: "USER" }), m) : null]);
  });
}

export function pushWalk(userIds: string[], name: string, link: string): Promise<void> {
  return quietly(() => send(loggedIn({ id: { in: userIds } }), { title: `${name} is walking`, body: "Open to follow the walk live.", url: `/walk/live#${link}`, tag: `walk-${link.slice(0, 22)}`, urgent: true }));
}

/** Somebody chose this account as a trusted contact. */
export function pushChosen(userId: string, name: string): Promise<void> {
  return quietly(() => send(loggedIn({ id: userId }), { title: `${name} chose you as a trusted contact`, body: "You are told when they press SOS or share a walk.", url: "/profile#contacts", tag: "contact" }));
}

export function pushReferral(referralId: string): Promise<void> {
  return quietly(async () => {
    const referral = await db.referral.findUnique({ where: { id: referralId }, select: { report: { select: { area: { select: { name: true } } } } } });
    if (referral) await send(toRole("POLICE"), { title: `New referral in ${referral.report.area.name}`, body: "Open CrimeWatch to see the details.", url: `/police/${referralId}`, tag: `referral-${referralId}` });
  });
}
