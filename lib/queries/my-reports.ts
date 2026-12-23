import "server-only";
import { db } from "@/lib/db";

/** A user's own submissions. Internal admin notes and AI triage are excluded. */
export async function getMyReports(userId: string) {
  return db.report.findMany({
    where: { authorId: userId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      status: true,
      trackingCode: true,
      rejectionReason: true,
      moderatorNote: true,
      createdAt: true,
      publishedAt: true,
      category: { select: { name: true, colour: true } },
      area: { select: { name: true } },
    },
  });
}
export type MyReport = Awaited<ReturnType<typeof getMyReports>>[number];
