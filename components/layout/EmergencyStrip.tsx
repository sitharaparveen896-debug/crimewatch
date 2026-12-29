import { Phone } from "lucide-react";
import { EMERGENCY_NUMBERS } from "@/lib/constants";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";

/** Always-visible emergency numbers (FR-31). All three fit on a 320 px phone. */
export function EmergencyStrip() {
  return (
    <div className="bg-danger-ink text-white">
      <div className="flex w-full items-center gap-2 px-2 py-1 sm:px-3">
      <div className="site-strip flex min-w-0 flex-1 [scrollbar-width:none] items-center gap-x-2.5 overflow-x-auto text-[0.875rem] whitespace-nowrap min-[400px]:gap-x-4 sm:gap-x-5">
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
      <LanguageSwitcher className="site-lang shrink-0" />
      </div>
    </div>
  );
}
