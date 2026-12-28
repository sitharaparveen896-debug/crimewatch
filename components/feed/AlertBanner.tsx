import { AlertOctagon, AlertTriangle, Info } from "lucide-react";
import type { ActiveAlert } from "@/lib/queries/alerts";
import { formatDate } from "@/lib/format";

const SEVERITY = {
  CRITICAL: { label: "Critical alert", Icon: AlertOctagon, cls: "bg-[#ffe9eb] ring-danger/40", icon: "text-danger-ink", chip: "bg-danger text-white" },
  WARNING: { label: "Warning", Icon: AlertTriangle, cls: "bg-amber-50 ring-amber-500/50", icon: "text-amber-900", chip: "bg-amber-400 text-amber-950" },
  INFO: { label: "Advisory", Icon: Info, cls: "bg-sky-50 ring-sky-500/40", icon: "text-sky-800", chip: "bg-sky-700 text-white" },
} as const;

export function AlertCard({ alert, compact = false }: { alert: ActiveAlert; compact?: boolean }) {
  const s = SEVERITY[alert.severity as keyof typeof SEVERITY] ?? SEVERITY.INFO;
  return (
    <article className={`flex gap-3 rounded-3xl p-3.5 shadow-card ring-1 ${s.cls}`}>
      <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-2xl ${s.chip}`}>
        <s.Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className={`text-xs font-semibold ${s.icon}`}>
          {s.label} · {alert.area ? alert.area.name : "City-wide"}
        </p>
        <h3 className="card-title mt-0.5 text-ink">{alert.title}</h3>
        <p className={`mt-1 text-sm text-muted ${compact ? "line-clamp-2" : ""}`}>{alert.body}</p>
        <p className="mt-1 text-xs text-faint">Until {formatDate(alert.expiresAt)}</p>
      </div>
    </article>
  );
}
