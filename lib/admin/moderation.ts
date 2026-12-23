import "server-only";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import type { ModerationFlag } from "@/lib/ai/local";
import { publicationBlockers } from "@/lib/ai/publish-check";
import { analyzeReport } from "@/lib/ai/analyze";
import { deleteReportImage } from "@/lib/uploads";
import type { ReportStatus } from "@/lib/constants";
import type { ReportAction } from "@/lib/validation-admin";

/**
 * Human moderation (FR-33, UC-05/06, SRS 5.2 workflow, Section 9).
 * Every state change writes its audit entry in the same transaction.
 * AI output is advisory: nothing here runs automatically (FR-40).
 */

export class ModerationError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const ALLOWED: Record<string, ReportStatus[]> = {
  publish: ["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"],
  reject: ["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"],
  request_changes: ["PENDING", "IN_REVIEW"],
  escalate: ["PENDING", "CHANGES_REQUESTED"],
  unpublish: ["PUBLISHED", "REFERRED"],
  merge: ["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"],
  refer: ["PUBLISHED"],
};

const STATUS_WORDS: Record<string, string> = {
  publish: "published",
  reject: "rejected",
  request_changes: "sent back for changes",
  escalate: "escalated",
  unpublish: "unpublished",
  merge: "merged",
  refer: "referred",
};

function assertAllowed(action: keyof typeof ALLOWED, status: string) {
  if (!ALLOWED[action]!.includes(status as ReportStatus)) {
    throw new ModerationError(409, `A report that is ${status.toLowerCase().replace("_", " ")} cannot be ${STATUS_WORDS[action]}.`);
  }
}

async function latestFlags(reportId: string): Promise<ModerationFlag[]> {
  const a = await db.aiAnalysis.findFirst({ where: { reportId }, orderBy: { createdAt: "desc" }, select: { riskFlags: true } });
  try {
    return a ? (JSON.parse(a.riskFlags) as ModerationFlag[]) : [];
  } catch {
    return [];
  }
}

export async function moderateReport(reportId: string, actorId: string, input: ReportAction): Promise<{ status: string; message: string }> {
  const report = await db.report.findFirst({
    where: { id: reportId, deletedAt: null },
    select: { id: true, status: true, title: true, imagePath: true, publishedAt: true, categoryId: true, areaId: true },
  });
  if (!report) throw new ModerationError(404, "Report not found.");
  const base = { actorId, targetType: "REPORT" as const, targetId: report.id };

  switch (input.action) {
    case "publish": {
      assertAllowed("publish", report.status);
      const [category, area] = await Promise.all([
        db.category.findFirst({ where: { slug: input.category }, select: { id: true } }),
        db.area.findFirst({ where: { slug: input.area }, select: { id: true, latitude: true, longitude: true } }),
      ]);
      if (!category) throw new ModerationError(400, "Please check the highlighted fields.", { fieldErrors: { category: "Choose a category from the list." } });
      if (!area) throw new ModerationError(400, "Please check the highlighted fields.", { fieldErrors: { area: "Choose an area from the list." } });

      const blockers = publicationBlockers(`${input.title}\n${input.publishedSummary}\n${input.description}`, await latestFlags(report.id));
      if (blockers.length) {
        throw new ModerationError(422, "Edit out the flagged details before publishing.", { blockers });
      }
      const removeImage = input.removeImage && Boolean(report.imagePath);
      await db.$transaction([
        db.report.update({
          where: { id: report.id },
          data: {
            status: "PUBLISHED",
            title: input.title,
            publishedSummary: input.publishedSummary,
            description: input.description,
            categoryId: category.id,
            areaId: area.id,
            approxLat: area.latitude,
            approxLng: area.longitude,
            publishedAt: new Date(),
            escalatedAt: null,
            moderatorNote: null,
            ...(removeImage ? { imagePath: null } : {}),
            ...(input.removePin ? { pinLat: null, pinLng: null } : {}),
          },
        }),
        auditOp({
          ...base,
          action: "REPORT_PUBLISHED",
          details: {
            from: report.status,
            editedTitle: input.title !== report.title,
            categoryChanged: category.id !== report.categoryId,
            areaChanged: area.id !== report.areaId,
            imageRemoved: removeImage,
            ...(input.removePin ? { pinRemoved: true } : {}),
          },
        }),
      ]);
      if (removeImage && report.imagePath) await deleteReportImage(report.imagePath);
      return { status: "PUBLISHED", message: "Published. The post is now visible in the feed and counts toward the area's concern level." };
    }

    case "reject": {
      assertAllowed("reject", report.status);
      await db.$transaction([
        db.report.update({ where: { id: report.id }, data: { status: "REJECTED", rejectionReason: input.reason, escalatedAt: null } }),
        auditOp({ ...base, action: "REPORT_REJECTED", details: { from: report.status, reason: input.reason } }),
      ]);
      return { status: "REJECTED", message: "Rejected. The reporter sees the reason when they track the report." };
    }

    case "request_changes": {
      assertAllowed("request_changes", report.status);
      await db.$transaction([
        db.report.update({ where: { id: report.id }, data: { status: "CHANGES_REQUESTED", moderatorNote: input.note } }),
        auditOp({ ...base, action: "REPORT_CHANGES_REQUESTED", details: { from: report.status, note: input.note } }),
      ]);
      return { status: "CHANGES_REQUESTED", message: "Changes requested. The reporter can edit and resubmit using their tracking code." };
    }

    case "escalate": {
      assertAllowed("escalate", report.status);
      await db.$transaction([
        db.report.update({ where: { id: report.id }, data: { status: "IN_REVIEW", escalatedAt: new Date() } }),
        auditOp({ ...base, action: "REPORT_ESCALATED", details: { from: report.status, note: input.note } }),
      ]);
      return { status: "IN_REVIEW", message: "Escalated. The report is marked for a second review." };
    }

    case "unpublish": {
      assertAllowed("unpublish", report.status);
      // Section 9 rule 5: removed from feed, search and map counts at once.
      await db.$transaction([
        db.report.update({ where: { id: report.id }, data: { status: "IN_REVIEW", publishedAt: null } }),
        auditOp({ ...base, action: "REPORT_UNPUBLISHED", details: { from: report.status, reason: input.reason } }),
      ]);
      return { status: "IN_REVIEW", message: "Unpublished. The post is hidden from the feed and map and is back in the queue." };
    }

    case "delete": {
      // Soft delete keeps audit history (SRS 5).
      await db.$transaction([
        db.report.update({ where: { id: report.id }, data: { deletedAt: new Date(), publishedAt: null } }),
        auditOp({ ...base, action: "REPORT_DELETED", details: { from: report.status, reason: input.reason } }),
      ]);
      return { status: report.status, message: "Deleted. The report is hidden everywhere; its audit history is kept." };
    }

    case "merge": {
      assertAllowed("merge", report.status);
      if (input.intoId === report.id) throw new ModerationError(400, "A report cannot be merged into itself.");
      const target = await db.report.findFirst({ where: { id: input.intoId, deletedAt: null }, select: { id: true, status: true } });
      if (!target) throw new ModerationError(404, "The report to merge into was not found.");
      await db.$transaction([
        db.report.update({
          where: { id: report.id },
          data: { status: "REJECTED", duplicateOfId: target.id, rejectionReason: "This concern has already been reported by someone else, so it was merged with the earlier report. Thank you for sharing it." },
        }),
        auditOp({ ...base, action: "REPORT_MERGED", details: { from: report.status, into: target.id, intoStatus: target.status } }),
      ]);
      return { status: "REJECTED", message: "Merged into the earlier report." };
    }

    case "dismiss_duplicates": {
      await db.$transaction([
        db.report.update({ where: { id: report.id }, data: { duplicatesDismissedAt: new Date() } }),
        auditOp({ ...base, action: "DUPLICATES_DISMISSED" }),
      ]);
      return { status: report.status, message: "Duplicate suggestions dismissed." };
    }

    case "reanalyze": {
      const analysis = await analyzeReport(report.id);
      await db.$transaction([auditOp({ ...base, action: "REPORT_REANALYZED", details: { source: analysis?.source ?? null } })]);
      return { status: report.status, message: analysis?.source === "CLAUDE" ? "Claude analysis refreshed." : "Local analysis refreshed." };
    }
  }
}

/** UC-06: refer a reviewed (published) report to the police viewer. Reporter identity is never included. */
export async function referReport(reportId: string, actorId: string, note: string) {
  const report = await db.report.findFirst({ where: { id: reportId, deletedAt: null }, select: { id: true, status: true } });
  if (!report) throw new ModerationError(404, "Report not found.");
  if (report.status === "REFERRED") throw new ModerationError(409, "This report has already been referred to police.");
  assertAllowed("refer", report.status);
  const [referral] = await db.$transaction([
    db.referral.create({ data: { reportId: report.id, referredById: actorId, note }, select: { id: true } }),
    db.report.update({ where: { id: report.id }, data: { status: "REFERRED" } }),
    auditOp({ actorId, action: "REPORT_REFERRED", targetType: "REPORT", targetId: report.id, details: { from: report.status } }),
  ]);
  return { referralId: referral.id, status: "REFERRED", message: "Referred. The report now appears in the police viewer; the reporter's identity is withheld." };
}
