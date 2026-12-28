import type { ReactNode } from "react";
import { X } from "lucide-react";
import { CONCERN_META, type ConcernLevel } from "@/lib/constants";

/** Short summary of the tapped area, laid over the lower edge of the map. */
export function AreaPeek({ area, onClose, className = "", children }: { area: { name: string; level: ConcernLevel; count: number }; onClose: () => void; className?: string; children: ReactNode }) {
  return (
    <div role="status" className={`absolute inset-x-3 bottom-12 z-10 flex items-center gap-2 rounded-2xl bg-surface py-2 pr-1 pl-4 shadow-card sm:right-auto sm:w-96 ${className}`}>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-base font-bold text-ink">{area.name}</p>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: CONCERN_META[area.level].colour }} />
          {CONCERN_META[area.level].label} concern, {area.count} report{area.count === 1 ? "" : "s"}
        </p>
      </div>
      {children}
      <button type="button" onClick={onClose} aria-label={`Close ${area.name}`} className="grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-tint hover:text-ink">
        <X aria-hidden className="size-[18px]" />
      </button>
    </div>
  );
}
