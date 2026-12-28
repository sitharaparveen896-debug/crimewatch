import { REPORT_STATUS_LABEL, type ReportStatus } from "@/lib/constants";

const STYLES: Record<ReportStatus, string> = {
  PENDING: "bg-amber-300 text-amber-950 ring-amber-400",
  IN_REVIEW: "bg-blue-700 text-white ring-blue-700",
  CHANGES_REQUESTED: "bg-violet-700 text-white ring-violet-700",
  PUBLISHED: "bg-emerald-700 text-white ring-emerald-700",
  REFERRED: "bg-emerald-700 text-white ring-emerald-700",
  REJECTED: "bg-slate-600 text-white ring-slate-600",
};

export function StatusBadge({ status }: { status: string }) {
  const s = (status in STYLES ? status : "PENDING") as ReportStatus;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${STYLES[s]}`}>
      {REPORT_STATUS_LABEL[s]}
    </span>
  );
}
