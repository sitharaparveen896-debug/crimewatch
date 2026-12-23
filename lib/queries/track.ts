import "server-only";
import { db } from "@/lib/db";
import { PUBLIC_STATUSES, REPORT_STATUS_LABEL, type ReportStatus } from "@/lib/constants";

export interface TrackedReport {
  trackingCode: string;
  status: ReportStatus;
  statusLabel: string;
  statusMessage: string;
  title: string;
  category: string;
  area: string;
  submittedAt: string;
  updatedAt: string;
  /** Shown to the submitter when a moderator declined to publish. */
  rejectionReason: string | null;
  /** Shown to the submitter when a moderator asked for changes. */
  moderatorNote: string | null;
  /** Public post id once published. */
  postId: string | null;
  /** The submitter's own text, only while changes are requested, so they can edit and resubmit (SRS 5.2). */
  editable: { title: string; description: string } | null;
}

const MESSAGE: Record<ReportStatus, string> = {
  PENDING: "Your report is waiting for a moderator. It is not visible publicly.",
  IN_REVIEW: "A moderator is reviewing your report. It is not visible publicly yet.",
  CHANGES_REQUESTED: "A moderator asked for changes before this can be published. See the note below.",
  PUBLISHED: "Your report was reviewed and published as an awareness post.",
  REFERRED: "Your report was reviewed, published as an awareness post and shared with authorised police personnel.",
  REJECTED: "A moderator decided not to publish this report.",
};

/**
 * Status for the submitter (UC-09). Never returns internal fields: no AI
 * triage, contact details, audit notes or police notes.
 */
export async function getTrackedReport(code: string): Promise<TrackedReport | null> {
  const r = await db.report.findUnique({
    where: { trackingCode: code },
    select: {
      id: true,
      trackingCode: true,
      status: true,
      title: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      rejectionReason: true,
      moderatorNote: true,
      deletedAt: true,
      category: { select: { name: true } },
      area: { select: { name: true } },
    },
  });
  if (!r || r.deletedAt) return null;
  const status = r.status as ReportStatus;
  return {
    trackingCode: r.trackingCode,
    status,
    statusLabel: REPORT_STATUS_LABEL[status] ?? status,
    statusMessage: MESSAGE[status] ?? "",
    title: r.title,
    category: r.category.name,
    area: r.area.name,
    submittedAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    rejectionReason: status === "REJECTED" ? r.rejectionReason : null,
    moderatorNote: status === "CHANGES_REQUESTED" ? r.moderatorNote : null,
    postId: PUBLIC_STATUSES.includes(status) ? r.id : null,
    editable: status === "CHANGES_REQUESTED" ? { title: r.title, description: r.description } : null,
  };
}
