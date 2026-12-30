import { BAND_META, COUNT_DAYS, FULL_DAYS, SAFETY_BANDS } from "@/lib/safety-score";

/** How the score comes about, in plain words. */
export function ScoreRules() {
  return (
    <details className="card p-3">
      <summary className="cursor-pointer font-semibold text-ink">How the safety score works</summary>
      <div className="mt-3 space-y-3 text-base text-muted">
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {SAFETY_BANDS.map((b) => (
            <li key={b} className="flex items-center gap-2 text-ink">
              <span aria-hidden className="size-4 shrink-0 rounded-full" style={{ backgroundColor: BAND_META[b].colour }} />
              <span className="font-semibold">{BAND_META[b].label}</span>
              <span>{BAND_META[b].range}</span>
            </li>
          ))}
        </ul>
        <ul className="list-disc space-y-1.5 pl-5 marker:text-brand">
          <li>Every area starts at 100. Each report that a moderator has checked and published lowers the score.</li>
          <li>Serious concerns, such as trafficking, lower it more than smaller ones, such as traffic safety.</li>
          <li>{`Reports count fully for ${FULL_DAYS} days, then less every day until ${COUNT_DAYS} days have passed.`}</li>
          <li>An active warning for the area lowers the score while it lasts.</li>
          <li>The score is a fixed calculation. If AI is switched on, it explains the reports, but it cannot change the score.</li>
          <li>A high score does not mean there is no risk. It can also mean that few people reported something.</li>
        </ul>
      </div>
    </details>
  );
}
