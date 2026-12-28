import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { AreasOverview, MapPin } from "@/lib/queries/areas";
import { CONCERN_LEVELS, CONCERN_META } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { HomeMap } from "@/components/home/HomeMap";

const SEVERITY_LABEL: Record<string, string> = { CRITICAL: "Critical alert", WARNING: "Warning", INFO: "Advisory" };

/** Top of the home page: the live map, the areas that need attention and the current alert. */
export function HomeOverview({ overview, pins }: { overview: AreasOverview; pins: MapPin[] }) {
  const { alerts, areas, filters } = overview;
  const reports = areas.reduce((sum, a) => sum + a.count, 0);
  const sorted = areas
    .toSorted((a, b) => CONCERN_LEVELS.indexOf(b.level) - CONCERN_LEVELS.indexOf(a.level) || b.score - a.score || a.name.localeCompare(b.name))
    .map(({ slug, name, lat, lng, radius, level, count }) => ({ slug, name, lat, lng, radius, level, count }));
  const alert = alerts[0];

  return (
    <div className="mb-8 space-y-3">
      <div className="space-y-2 lg:flex lg:items-end lg:justify-between lg:gap-6 lg:space-y-0">
        <div>
          <h1 className="font-banner! text-[2.5rem] leading-none tracking-normal! text-ink">
            {reports === 0 ? "No" : reports} concern{reports === 1 ? "" : "s"} reported in Kochi
          </h1>
          <p className="mt-1 text-sm text-muted">Last {filters.windowDays} days, reviewed by moderators</p>
        </div>
        <ul aria-label="Concern levels on the map" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink">
          {CONCERN_LEVELS.map((l) => (
            <li key={l} className="flex items-center gap-1.5">
              <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: CONCERN_META[l].colour }} />
              {CONCERN_META[l].label}
            </li>
          ))}
        </ul>
      </div>

      <HomeMap areas={sorted} pins={pins}>
        {alert && (
          <Link href="/alerts" className="tone-fill tone-orange flex items-center gap-3 rounded-2xl p-4">
            <span className="min-w-0 flex-1">
              <span className="block text-xs">
                {SEVERITY_LABEL[alert.severity] ?? "Advisory"}, {alert.area?.name ?? "city-wide"}
              </span>
              <span className="mt-1 block font-display text-lg font-semibold">{alert.title}</span>
              <span className="mt-1 block text-xs">
                Until {formatDate(alert.expiresAt)}
                {alerts.length > 1 && `, and ${alerts.length - 1} more alert${alerts.length === 2 ? "" : "s"}`}
              </span>
            </span>
            <ArrowRight aria-hidden className="size-[18px] shrink-0" />
          </Link>
        )}
        <nav aria-label="More" className="grid grid-cols-2 gap-2">
          <Link href="/track" className="btn btn-secondary px-2">
            Track a report
          </Link>
          <Link href="/tips" className="btn btn-secondary px-2">
            Safety tips
          </Link>
        </nav>
      </HomeMap>
    </div>
  );
}