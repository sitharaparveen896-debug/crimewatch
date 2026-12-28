import { AlertOctagon, AlertTriangle, Info } from "lucide-react";
import type { ActiveAlert } from "@/lib/queries/alerts";
import { formatDate } from "@/lib/format";

const SEVERITY = {
  CRITICAL: { label: "Critical alert", Icon: AlertOctagon, cls: "bg-[#c31d2a] text-white", chip: "text-[#c31d2a]" },
  WARNING: { label: "Warning", Icon: AlertTriangle, cls: "bg-[#ffc233] text-[#06141d]", chip: "text-[#7a4b00]" },
  INFO: { label: "Advisory", Icon: Info, cls: "tone-fill tone-blue", chip: "text-[#1b63c4]" },
} as const;

export function AlertCard({ alert, compact = false }: { alert: ActiveAlert; compact?: boolean }) {
  const s = SEVERITY[alert.severity as keyof typeof SEVERITY] ?? SEVERITY.INFO;
  return (
    <article className={`flex gap-3 rounded-3xl p-3 shadow-card ${s.cls}`}>
      <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-xl bg-white ${s.chip}`}>
        <s.Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className={"text-sm font-semibold"}>
          {s.label} · {alert.area ? alert.area.name : "City-wide"}
        </p>
        <h3 className="card-title mt-0.5">{alert.title}</h3>
        <p className={`mt-1 text-sm ${compact ? "line-clamp-2" : ""}`}>{alert.body}</p>
        <p className="mt-1 text-sm">Until {formatDate(alert.expiresAt)}</p>
      </div>
    </article>
  );
}
