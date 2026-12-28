import { Phone } from "lucide-react";
import { EMERGENCY_NUMBERS } from "@/lib/constants";

/** Always-visible emergency numbers (FR-31). All three fit on a 320 px phone. */
export function EmergencyStrip() {
  return (
    <div className="bg-danger-ink text-white">
      <div className="mx-auto flex max-w-[96rem] items-center gap-x-2.5 px-2 py-1 text-xs min-[360px]:gap-x-4 whitespace-nowrap sm:gap-x-5 sm:px-3">
        <span className="flex items-center gap-1.5 font-semibold text-white">
          <Phone aria-hidden className="size-3.5" />
          <span className="sr-only sm:not-sr-only">Emergency?</span>
        </span>
        {EMERGENCY_NUMBERS.map((n) => (
          <a
            key={n.number}
            href={`tel:${n.number}`}
            className="rounded underline-offset-2 hover:underline"
            aria-label={`${n.label}: call ${n.number}`}
          >
            <span className="sm:hidden">{n.short}</span>
            <span className="hidden sm:inline">{n.label}</span> <strong className="font-bold text-[#ffe08a]">{n.number}</strong>
          </a>
        ))}
      </div>
    </div>
  );
}
