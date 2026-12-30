import { BellRing, Clock, TrendingDown, TrendingUp } from "lucide-react";
import type { SafetyTexts } from "@/lib/ai/safety";
import type { AreaSafety } from "@/lib/queries/safety";
import { COUNT_DAYS } from "@/lib/safety-score";
import { RiskBadge, ScoreDial } from "@/components/safety/ScoreDial";
import { SafetyAdvice } from "@/components/safety/SafetyAdvice";

const TREND = {
  more: ["More reports than in the 30 days before.", TrendingUp],
  fewer: ["Fewer reports than in the 30 days before.", TrendingDown],
  same: ["As many reports as in the 30 days before.", Clock],
} as const;

/** The safety score of one area with its risk level, threats and precautions. */
export function SafetyScoreCard({ safety: s, ai, general }: { safety: AreaSafety; ai: SafetyTexts | null; general: string[] }) {
  const [trend, TrendIcon] = s.trend ? TREND[s.trend] : [null, Clock];
  return (
    <section aria-labelledby="safety-h" data-score={s.score} className="card space-y-4 p-3 sm:p-5">
      <div className="flex flex-col items-center gap-x-6 gap-y-3 sm:flex-row">
        <ScoreDial score={s.score} band={s.band} className="w-44 shrink-0" />
        <div className="w-full min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:justify-start">
            <h2 id="safety-h" className="section-title text-ink">
              Safety score
            </h2>
            <RiskBadge band={s.band} />
          </div>
          <ul className="space-y-1 text-base text-muted">
            <li>
              {s.count === 0 ? `No checked reports in the last ${COUNT_DAYS} days.` : `Based on ${s.count} checked report${s.count === 1 ? "" : "s"} from the last ${COUNT_DAYS} days.`}
            </li>
            {s.demo && <li className="font-semibold text-ink">This includes demo posts.</li>}
            {s.count > 0 && s.count < 3 && <li>There are few reports, so take the score as a rough guide.</li>}
            {trend && (
              <li className="flex items-start gap-2">
                <TrendIcon aria-hidden className="mt-1 size-[18px] shrink-0" /> <span>{trend}</span>
              </li>
            )}
            {s.time && (
              <li className="flex items-start gap-2">
                <Clock aria-hidden className="mt-1 size-[18px] shrink-0" /> <span>{s.time}</span>
              </li>
            )}
            {s.alerts.map((a) => (
              <li key={a} className="flex items-start gap-2 font-semibold text-ink">
                <BellRing aria-hidden className="mt-1 size-[18px] shrink-0" /> <span>{a}</span>
              </li>
            ))}
            {s.newest && <li className="text-sm">{`Newest report: ${s.newest}`}</li>}
          </ul>
        </div>
      </div>
      <SafetyAdvice threats={s.threats} general={general} ai={ai} />
    </section>
  );
}
