const STYLE: Record<string, string> = {
  high: "bg-danger/15 text-danger-ink ring-danger/50",
  medium: "bg-amber-500/10 text-amber-800 ring-amber-500/40",
  low: "bg-emerald-500/10 text-emerald-800 ring-emerald-500/30",
};

/** AI risk level for moderators; always text, never colour alone. */
export function RiskBadge({ level }: { level: string }) {
  const l = level in STYLE ? level : "low";
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ${STYLE[l]}`}>{l.charAt(0).toUpperCase() + l.slice(1)} risk</span>;
}

/** "Claude analysis" vs "Local analysis" label (FR-38). */
export function SourceBadge({ source }: { source: string }) {
  const claude = source === "CLAUDE";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ${claude ? "bg-violet-500/10 text-violet-800 ring-violet-500/30" : "bg-tint text-muted ring-edge-strong"}`}>
      {claude ? "Claude analysis" : "Local analysis"}
    </span>
  );
}

export const FLAG_LABEL: Record<string, string> = {
  personal_data: "Personal data",
  identifying_details: "Identifying details",
  accusation_as_fact: "Accusation as fact",
  abusive_language: "Abusive language",
  spam: "Spam",
};
