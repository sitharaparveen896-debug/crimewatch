import { getLiveUpdates } from "@/lib/queries/updates";
import { TickerStrip } from "@/components/layout/TickerStrip";

/** Live strip under the header. Reads the database, so it is rendered inside <Suspense>. */
export async function LiveTicker() {
  return <TickerStrip initial={await getLiveUpdates()} />;
}

export function LiveTickerSkeleton() {
  return <div aria-hidden className="h-12 bg-ink" />;
}
