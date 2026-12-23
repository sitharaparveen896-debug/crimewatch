import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHero } from "@/components/layout/PageHero";
import { getConcernThresholds } from "@/lib/concern";
import { getAreasOverview, getMapPins, MAP_WINDOWS, parseMapFilters, type AreasOverview } from "@/lib/queries/areas";
import { ConcernLegend } from "@/components/map/ConcernBadge";
import { MapExplorer, type ExplorerArea } from "@/components/map/MapExplorer";

export const metadata: Metadata = {
  title: "Safety map",
  description: "Kochi neighbourhoods shaded by community concern level, from moderator-reviewed reports only.",
};

/** Safety instructions for an area: tips for its most common categories, else general tips (FR-26). */
function instructionsFor(o: AreasOverview, top: ExplorerArea["topCategories"]) {
  const out: { title: string; body: string }[] = [];
  for (const c of top.slice(0, 2)) {
    const tip = o.tips[c.slug]?.[0];
    if (tip) out.push({ title: tip.title, body: tip.body });
    else {
      const cat = o.categories.find((x) => x.slug === c.slug);
      if (cat) out.push({ title: `${cat.name} safety`, body: cat.safetyTip });
    }
  }
  if (out.length === 0) out.push(...o.generalTips.slice(0, 2).map((t) => ({ title: t.title, body: t.body })));
  return out;
}

function toExplorer(o: AreasOverview): ExplorerArea[] {
  const alertById = new Map(o.alerts.map((a) => [a.id, a]));
  return o.areas.map((a) => ({
    slug: a.slug,
    name: a.name,
    description: a.description,
    lat: a.lat,
    lng: a.lng,
    radius: a.radius,
    level: a.level,
    score: a.score,
    count: a.count,
    topCategories: a.topCategories,
    alerts: a.alertIds.flatMap((id) => {
      const al = alertById.get(id);
      return al ? [{ id: al.id, title: al.title, severity: al.severity }] : [];
    }),
    instructions: instructionsFor(o, a.topCategories),
  }));
}

async function MapSection({ searchParams }: { searchParams: PageProps<"/map">["searchParams"] }) {
  const sp = await searchParams;
  const { windowDays: defaultWindow } = await getConcernThresholds();
  const filters = parseMapFilters(sp, defaultWindow);
  const [o, pins] = await Promise.all([getAreasOverview(filters), getMapPins(filters)]);
  const category = o.categories.find((c) => c.slug === o.filters.category) ?? null;
  const view = sp.view === "list" ? "list" : "map";

  return (
    <div className="space-y-4">
      <form method="get" action="/map" className="card grid grid-cols-2 gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="grid min-w-0 gap-1">
          <span className="text-sm font-semibold text-ink">Time period</span>
          <select name="window" defaultValue={String(o.filters.windowDays)} className="input">
            {MAP_WINDOWS.map((w) => (
              <option key={w} value={w}>
                Last {w} days
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">
          <span className="text-sm font-semibold text-ink">Category</span>
          <select name="category" defaultValue={o.filters.category} className="input">
            <option value="">All categories</option>
            {o.categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {view === "list" && <input type="hidden" name="view" value="list" />}
        <button type="submit" className="btn btn-primary col-span-2 sm:col-span-1">
          Update map
        </button>
      </form>

      <MapExplorer
        key={`${o.filters.windowDays}-${o.filters.category}`}
        areas={toExplorer(o)}
        pins={pins}
        cityWideAlerts={o.alerts.filter((a) => !a.area).map((a) => ({ id: a.id, title: a.title, severity: a.severity }))}
        windowDays={o.filters.windowDays}
        categoryName={category?.name ?? null}
        initialView={view}
      />

      <details className="card p-4">
        <summary className="cursor-pointer font-semibold text-ink">How concern levels work</summary>
        <div className="mt-3">
          <ConcernLegend thresholds={o.thresholds} windowDays={o.filters.windowDays} />
        </div>
      </details>
    </div>
  );
}

function MapSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading map" className="space-y-4">
      <div className="h-24 animate-pulse rounded-2xl bg-tint" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="h-[min(62vh,560px)] min-h-80 animate-pulse rounded-2xl bg-tint" />
        <div className="h-64 animate-pulse rounded-2xl bg-tint" />
      </div>
    </div>
  );
}

export default function MapPage({ searchParams }: PageProps<"/map">) {
  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-4 sm:py-6">
      <PageHero title="Safety map">
        Tap an area to see concerns, or drop a pin to report one. This is not official crime data, and pins are approximate. In an emergency call <a href="tel:112" className="font-bold text-white underline">112</a>.
      </PageHero>
      <Suspense fallback={<MapSkeleton />}>
        <MapSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
