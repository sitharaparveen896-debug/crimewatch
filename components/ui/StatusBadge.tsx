import { REPORT_STATUS_LABEL, type ReportStatus } from "@/lib/constants";

const STYLES: Record<ReportStatus, string> = {
  PENDING: "bg-amber-500/10 text-amber-800 ring-amber-500/40",
  IN_REVIEW: "bg-sky-500/10 text-sky-800 ring-sky-500/30",
  CHANGES_REQUESTED: "bg-violet-500/10 text-violet-800 ring-violet-500/30",
  PUBLISHED: "bg-emerald-500/10 text-emerald-800 ring-emerald-500/30",
  REFERRED: "bg-emerald-500/10 text-emerald-800 ring-emerald-500/30",
  REJECTED: "bg-tint text-ink ring-edge-strong",
};

export function StatusBadge({ status }: { status: string }) {
  const s = (status in STYLES ? status : "PENDING") as ReportStatus;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${STYLES[s]}`}>
      {REPORT_STATUS_LABEL[s]}
    </span>
  );
}
