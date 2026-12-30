import Link from "next/link";
import { ArrowRight, Footprints, Gauge } from "lucide-react";
import type { AreasOverview, MapPin } from "@/lib/queries/areas";
import { CONCERN_LEVELS, CONCERN_META } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { HomeMap } from "@/components/home/HomeMap";
import { ScanButton } from "@/components/scan/ScanButton";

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
    <div className="mb-8">
      <div className="hero-card tone-blue -mx-2 -mt-4 space-y-3 px-3 py-4 text-white sm:mx-0 sm:mt-0 sm:mb-3 sm:rounded-2xl sm:px-5 lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-6 lg:space-y-0">
        <div>
          <h1 className="font-banner! text-[3rem] leading-[0.95] tracking-normal! lg:text-[3.5rem]">
            {reports === 0 ? "No" : reports} concern{reports === 1 ? "" : "s"} reported in Kochi
          </h1>
          <p className="mt-1.5 text-base">Last {filters.windowDays} days, reviewed by moderators</p>
        </div>
        <ScanButton areas={sorted} pins={pins} days={filters.windowDays} />
        <ul aria-label="Concern levels on the map" className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-semibold min-[360px]:gap-x-4">
          {CONCERN_LEVELS.map((l) => (
            <li key={l} className="flex items-center gap-1.5">
              <span aria-hidden className="size-3.5 rounded-full ring-2 ring-white" style={{ backgroundColor: CONCERN_META[l].colour }} />
              {CONCERN_META[l].label}
            </li>
          ))}
        </ul>
      </div>

      <HomeMap areas={sorted} pins={pins}>
        {alert && (
          <Link href="/alerts" className="tone-fill tone-orange flex items-center gap-3 rounded-2xl p-4">
            <span className="min-w-0 flex-1">
              <span className="block text-sm">
                {SEVERITY_LABEL[alert.severity] ?? "Advisory"}, {alert.area?.name ?? "city-wide"}
              </span>
              <span className="mt-1 block font-display text-lg font-semibold">{alert.title}</span>
              <span className="mt-1 block text-sm">
                Until {formatDate(alert.expiresAt)}
                {alerts.length > 1 && `, and ${alerts.length - 1} more alert${alerts.length === 2 ? "" : "s"}`}
              </span>
            </span>
            <ArrowRight aria-hidden className="size-[18px] shrink-0" />
          </Link>
        )}
        <nav aria-label="More" className="grid grid-cols-2 gap-2">
          <Link href="/walk" className="btn tone-fill tone-teal col-span-2 min-h-14 px-2 text-lg">
            <Footprints aria-hidden className="size-6" /> Walk With Me
          </Link>
          <Link href="/safety" className="btn tone-fill tone-blue col-span-2 px-2">
            <Gauge aria-hidden className="size-5" /> Safety score of every area
          </Link>
          <Link href="/track" className="btn tone-fill tone-violet px-2">
            Track a report
          </Link>
          <Link href="/tips" className="btn tone-fill tone-cyan px-2">
            Safety tips
          </Link>
        </nav>
      </HomeMap>
    </div>
  );
}