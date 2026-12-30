import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getSafetyScores } from "@/lib/queries/safety";
import { PageHero } from "@/components/layout/PageHero";
import { ScoreRules } from "@/components/safety/ScoreRules";
import { RiskBadge, ScoreTile } from "@/components/safety/ScoreDial";
import { AutoRefresh } from "@/components/ui/AutoRefresh";

export const metadata: Metadata = {
  title: "Safety scores",
  description: "A safety score from 0 to 100 for every area in Kochi, from moderator-checked reports.",
};

async function Scores() {
  const areas = await getSafetyScores();
  return (
    <div className="space-y-4">
      <AutoRefresh />
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-4">
        {areas.map((a) => (
          <li key={a.slug} className="min-w-0">
            <Link href={`/areas/${a.slug}`} data-area={a.slug} data-score={a.score} className="card flex h-full items-center gap-3 p-3 hover:ring-2 hover:ring-brand">
              <ScoreTile score={a.score} band={a.band} />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="block font-display text-lg leading-tight font-bold text-ink">{a.name}</span>
                <RiskBadge band={a.band} />
                <span className="block text-base text-muted">{a.threats[0] ? a.threats[0].name : "No checked reports"}</span>
              </span>
              <ArrowRight aria-hidden className="size-5 shrink-0 text-brand" />
            </Link>
          </li>
        ))}
      </ul>
      {areas.some((a) => a.demo) && <p className="text-base text-muted">Some of these scores include demo posts.</p>}
      <ScoreRules />
    </div>
  );
}

export default function SafetyPage() {
  return (
    <div className="w-full px-2 py-4 sm:px-3 sm:py-6">
      <PageHero title="Safety scores" tone="blue">
        <p>0 to 100 for every area. Higher is better. Scores change as soon as a moderator publishes a new report.</p>
      </PageHero>
      <Suspense fallback={<div aria-busy="true" aria-label="Loading safety scores" className="card h-96" />}>
        <Scores />
      </Suspense>
      <p className="mt-4 text-base text-muted">
        This is not official crime data. In an emergency call <a href="tel:112" className="font-bold text-ink underline">112</a>.
      </p>
    </div>
  );
}
