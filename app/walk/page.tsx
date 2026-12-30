import { Suspense } from "react";
import type { Metadata } from "next";
import { getConcernThresholds } from "@/lib/concern";
import { getAreasOverview, parseMapFilters } from "@/lib/queries/areas";
import { WalkScreen } from "@/components/walk/screens";

export const metadata: Metadata = {
  title: "Walk With Me",
  description: "Share your walk live with people you trust, with route alerts, an arrival timer and Emergency SOS.",
};

async function Walk() {
  const { windowDays } = await getConcernThresholds();
  const { areas } = await getAreasOverview(parseMapFilters({}, windowDays));
  return <WalkScreen areas={areas.map(({ slug, name, lat, lng, radius, level }) => ({ slug, name, lat, lng, radius, level }))} />;
}

export default function WalkPage() {
  return (
    <div className="w-full space-y-3 px-2 py-4 sm:px-3 sm:py-6">
      <header>
        <h1 className="page-title text-ink">Walk With Me</h1>
        <p className="text-base text-muted">Let people you trust follow your walk until you arrive.</p>
      </header>
      <Suspense fallback={<div aria-busy="true" aria-label="Loading" className="card h-96" />}>
        <Walk />
      </Suspense>
    </div>
  );
}
