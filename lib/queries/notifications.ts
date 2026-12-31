import "server-only";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/session";
import { getActiveAlerts } from "@/lib/queries/alerts";
import { listSos, sosForContact } from "@/lib/sos-alerts";

export interface NotificationItem {
  id: string;
  title: string;
  text: string;
  href: string;
  at: string;
}

const OWN_REPORT_TITLE: Record<string, string> = {
  PUBLISHED: "Your report was published",
  // The reporter is not told about the police referral here.
  REFERRED: "Your report was published",
  REJECTED: "Your report was not published",
  CHANGES_REQUESTED: "Please update your report",
};

/**
 * Header notifications, built from existing records, so there is nothing to
 * keep in sync. Admins see new reports and flags, police see new referrals,
 * citizens see decisions on their own reports, and everyone sees safety alerts.
 */
export async function getNotifications(user: SessionUser | null): Promise<NotificationItem[]> {
  const own = async (): Promise<NotificationItem[]> => {
    if (user?.role === "ADMIN") {
      const [reports, flags] = await Promise.all([
        db.report.findMany({ where: { status: "PENDING", deletedAt: null }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, title: true, createdAt: true, area: { select: { name: true } } } }),
        db.flag.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, reason: true, createdAt: true } }),
      ]);
      return [
        ...reports.map((r) => ({ id: `report-${r.id}`, title: `New report in ${r.area.name}`, text: r.title, href: `/admin/queue/${r.id}`, at: r.createdAt.toISOString() })),
        ...flags.map((f) => ({ id: `flag-${f.id}`, title: "Content was flagged", text: f.reason, href: "/admin/flags", at: f.createdAt.toISOString() })),
      ];
    }
    if (user?.role === "POLICE") {
      const referrals = await db.referral.findMany({
        where: { policeStatus: "RECEIVED", report: { deletedAt: null } },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, createdAt: true, report: { select: { title: true, area: { select: { name: true } } } } },
      });
      return referrals.map((r) => ({ id: `referral-${r.id}`, title: `New referral in ${r.report.area.name}`, text: r.report.title, href: `/police/${r.id}`, at: r.createdAt.toISOString() }));
    }
    if (user) {
      const reports = await db.report.findMany({
        where: { authorId: user.id, deletedAt: null, status: { in: Object.keys(OWN_REPORT_TITLE) } },
        orderBy: { updatedAt: "desc" },
        take: 10,
        select: { id: true, title: true, status: true, publishedAt: true, updatedAt: true },
      });
      return reports.map((r) => ({
        id: `mine-${r.id}-${r.publishedAt ? "PUBLISHED" : r.status}`,
        title: OWN_REPORT_TITLE[r.status] ?? "Report update",
        text: r.title,
        href: r.publishedAt ? `/posts/${r.id}` : "/profile",
        at: (r.publishedAt ?? r.updatedAt).toISOString(),
      }));
    }
    return [];
  };

  /** SOS alerts and live walks that were sent to this person. */
  const urgent = async (): Promise<NotificationItem[]> => {
    if (!user) return [];
    const staff = user.role === "ADMIN" || user.role === "POLICE";
    const [sos, walks] = await Promise.all([
      staff ? listSos(false) : sosForContact(user.id),
      db.walkNotice.findMany({ where: { userId: user.id, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, take: 5 }),
    ]);
    return [
      ...sos.map((s) => ({ id: `sos-${s.id}`, title: `SOS: ${s.person?.name ?? "Person without an account"}`, text: s.status === "CANCELLED" ? "They said they are safe." : "Open to see the exact location.", href: `/sos/${s.id}`, at: s.at })),
      ...walks.map((w) => ({ id: `walk-${w.id}`, title: `${w.fromName} is walking`, text: "Open to follow the walk live.", href: `/walk/live#${w.link}`, at: w.createdAt.toISOString() })),
    ];
  };

  const [mine, sent, alerts] = await Promise.all([own(), urgent(), getActiveAlerts({ limit: 5 })]);
  return [...sent, ...mine, ...alerts.map((a) => ({ id: `alert-${a.id}`, title: `Safety alert: ${a.area?.name ?? "city-wide"}`, text: a.title, href: "/alerts", at: a.startsAt.toISOString() }))]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 15);
}
