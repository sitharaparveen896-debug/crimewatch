"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, BellRing, List, Map as MapIcon, MapPin, ShieldCheck, X } from "lucide-react";
import { CONCERN_LEVELS } from "@/lib/constants";
import type { ConcernLevel } from "@/lib/constants";
import { CategoryChip } from "@/components/feed/CategoryChip";
import { ConcernBadge } from "@/components/map/ConcernBadge";
import type { SafetyMapInnerProps } from "@/components/map/SafetyMapInner";
import { MapBoundary } from "@/components/map/MapBoundary";
import { AreaPeek } from "@/components/map/AreaPeek";
import { BAND_META, type SafetyBand } from "@/lib/safety-score";
import { usePinDrop } from "@/components/map/usePinDrop";

const SafetyMapInner = dynamic<SafetyMapInnerProps>(() => import("@/components/map/SafetyMapInner"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-full w-full animate-pulse bg-tint" />,
});

export interface ExplorerArea {
  slug: string;
  name: string;
  description: string;
  lat: number;
  lng: number;
  radius: number;
  level: ConcernLevel;
  score: number;
  count: number;
  /** Always from the last 90 days, whatever the filters say. */
  safety: { score: number; band: SafetyBand } | null;
  topCategories: { slug: string; name: string; colour: string; icon: string; count: number }[];
  alerts: { id: string; title: string; severity: string }[];
  /** Safety instructions for the area's most common categories (or general tips). */
  instructions: { title: string; body: string }[];
}

interface Props {
  areas: ExplorerArea[];
  pins: SafetyMapInnerProps["pins"];
  cityWideAlerts: { id: string; title: string; severity: string }[];
  windowDays: number;
  categoryName: string | null;
  initialView: "map" | "list";
}

const LEVEL_RANK: Record<ConcernLevel, number> = { CRITICAL: 3, HIGH: 2, MODERATE: 1, LOW: 0 };

export function MapExplorer({ areas, pins, cityWideAlerts, windowDays, categoryName, initialView }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<"map" | "list">(initialView);
  const pin = usePinDrop(areas);
  const sorted = [...areas].sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || b.score - a.score || a.name.localeCompare(b.name));
  const area = areas.find((a) => a.slug === selected);
  const scope = `${categoryName ? `${categoryName.toLowerCase()} reports` : "reviewed reports"} in the last ${windowDays} days`;

  const showPanel = (block: ScrollLogicalPosition) => requestAnimationFrame(() => document.getElementById("area-panel")?.scrollIntoView({ behavior: "smooth", block }));
  const select = (slug: string) => {
    setSelected(slug);
    // Picked from the list under the map: keep the details in view.
    showPanel("nearest");
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
      <div role="tablist" aria-label="Choose view" className="inline-flex rounded-xl bg-tint-hover p-1">
        {(
          [
            ["map", "Map", MapIcon],
            ["list", "List", List],
          ] as const
        ).map(([v, label, Icon]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            aria-controls={`view-${v}`}
            onClick={() => setView(v)}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-md px-2.5 min-[360px]:px-4 text-sm font-semibold transition-colors ${
              view === v ? "tone-fill tone-blue" : "text-ink hover:text-ink"
            }`}
          >
            <Icon aria-hidden className="size-4" /> {label}
          </button>
        ))}
      </div>
      {view === "map" && !pin.placing && (
        <button type="button" onClick={pin.start} className="btn btn-report">
          <MapPin aria-hidden className="size-4" /> Drop a pin
        </button>
      )}
      </div>

      {view === "map" && pin.placing && (
        <div role="status" className="card flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
          <p className="min-h-[2.6rem] min-w-0 flex-1 basis-60 text-ink">
            {pin.message}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={pin.stop} className="btn btn-secondary">
              Cancel
            </button>
            {/* Always shown, so placing a pin does not push the map down. */}
            <button type="button" onClick={pin.report} disabled={!pin.canReport} className="btn btn-report">
              Report here
            </button>
          </div>
        </div>
      )}

      {view === "map" ? (
        <div id="view-map" role="tabpanel" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="relative -mx-2 h-[calc(100svh-27rem)] min-h-80 overflow-hidden bg-surface shadow-card sm:mx-0 sm:rounded-2xl lg:h-[min(70vh,640px)]">
            <MapBoundary>
              <SafetyMapInner areas={areas} selected={selected} onSelect={setSelected} pins={pins} placing={pin.placing} draft={pin.draft} onPlace={pin.place} />
            </MapBoundary>
            {area && !pin.placing && (
              <AreaPeek area={area} onClose={() => setSelected(null)} className="lg:hidden">
                <button type="button" onClick={() => showPanel("start")} className="btn btn-secondary shrink-0">
                  Details
                </button>
              </AreaPeek>
            )}
          </div>
          <div id="area-panel" aria-live="polite" className="min-w-0 scroll-mt-20">
            {area ? (
              <AreaPanel area={area} scope={scope} windowDays={windowDays} onClose={() => setSelected(null)} />
            ) : (
              <div className="card space-y-3 p-3">
                <h2 className="card-title text-ink">Tap an area to see details</h2>
                <p className="text-sm text-muted">Circle colours show the concern level from {scope}, and the number is the report count. Pins are approximate spots from published reports.</p>
                <h3 className="font-display text-base font-semibold pt-1 text-ink">Highest concern right now</h3>
                <ul className="space-y-1">
                  {sorted.slice(0, 4).map((a) => (
                    <li key={a.slug}>
                      <button
                        type="button"
                        onClick={() => select(a.slug)}
                        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2 text-left text-sm text-ink hover:bg-tint"
                      >
                        <span className="truncate font-display text-base font-bold">{a.name}</span>
                        <ConcernBadge level={a.level} />
                      </button>
                    </li>
                  ))}
                </ul>
                {cityWideAlerts.length > 0 && <CityWide alerts={cityWideAlerts} />}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div id="view-list" role="tabpanel" className="space-y-3">
          <p className="text-sm text-muted">
            Same data as the map, sorted by concern level. Counts are {scope}.
          </p>
          {cityWideAlerts.length > 0 && (
            <div className="card p-3">
              <CityWide alerts={cityWideAlerts} />
            </div>
          )}
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {sorted.map((a) => (
              <li key={a.slug} className="card flex min-w-0 flex-col gap-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="card-title text-ink">{a.name}</h2>
                  <ConcernBadge level={a.level} />
                </div>
                <p className="text-sm text-muted">
                  {a.count} reviewed report{a.count === 1 ? "" : "s"}
                  {a.alerts.length > 0 && ` · ${a.alerts.length} active alert${a.alerts.length === 1 ? "" : "s"}`}
                </p>
                {a.safety && <SafetyLine {...a.safety} />}
                {a.topCategories.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {a.topCategories.map((c) => (
                      <CategoryChip key={c.slug} name={`${c.name} · ${c.count}`} colour={c.colour} icon={c.icon} />
                    ))}
                  </div>
                )}
                <Link href={`/areas/${a.slug}?window=${windowDays}`} className="mt-auto inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand hover:underline">
                  {a.name} safety overview <ArrowRight aria-hidden className="size-4" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="sr-only">Concern levels from lowest to highest: {CONCERN_LEVELS.join(", ").toLowerCase()}.</p>
        </div>
      )}
    </div>
  );
}

function SafetyLine({ score, band }: { score: number; band: SafetyBand }) {
  return (
    <p className="flex items-center gap-2 text-base font-semibold text-ink">
      <span aria-hidden className="size-3.5 shrink-0 rounded-full" style={{ backgroundColor: BAND_META[band].colour }} />
      <span>{`Safety score ${score}, ${BAND_META[band].label.toLowerCase()}`}</span>
    </p>
  );
}

function CityWide({ alerts }: { alerts: Props["cityWideAlerts"] }) {
  return (
    <div className="space-y-1">
      <h3 className="font-display text-base font-semibold flex items-center gap-1.5 text-ink">
        <BellRing aria-hidden className="size-4 text-brand" /> City-wide alerts
      </h3>
      <ul className="space-y-1 text-sm text-muted">
        {alerts.map((a) => (
          <li key={a.id} className={a.severity === "CRITICAL" ? "text-danger-ink" : undefined}>
            {a.title}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AreaPanel({ area, scope, windowDays, onClose }: { area: ExplorerArea; scope: string; windowDays: number; onClose: () => void }) {
  return (
    <section aria-labelledby="area-panel-title" className="card space-y-4 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1.5">
          <h2 id="area-panel-title" className="section-title text-ink">
            {area.name}
          </h2>
          <ConcernBadge level={area.level} size="md" />
        </div>
        <button type="button" onClick={onClose} aria-label="Close area details" className="-m-1 grid size-10 place-items-center rounded-lg text-muted hover:bg-tint hover:text-ink">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {area.safety && <SafetyLine {...area.safety} />}
      <p className="text-sm text-muted">
        <strong className="text-ink">{area.count}</strong> {scope.replace("reviewed reports", `reviewed report${area.count === 1 ? "" : "s"}`)}.
      </p>

      {area.topCategories.length > 0 ? (
        <div className="space-y-1.5">
          <h3 className="font-display text-base font-semibold text-ink">Most common concerns</h3>
          <div className="flex flex-wrap gap-1.5">
            {area.topCategories.map((c) => (
              <CategoryChip key={c.slug} name={`${c.name} · ${c.count}`} colour={c.colour} icon={c.icon} />
            ))}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">No reviewed reports in this period.</p>
      )}

      {area.alerts.length > 0 && (
        <div className="space-y-1">
          <h3 className="font-display text-base font-semibold flex items-center gap-1.5 text-ink">
            <BellRing aria-hidden className="size-4 text-brand" /> Active alerts
          </h3>
          <ul className="space-y-1 text-sm text-muted">
            {area.alerts.map((a) => (
              <li key={a.id} className={a.severity === "CRITICAL" ? "text-danger-ink" : undefined}>
                {a.title}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="font-display text-base font-semibold flex items-center gap-1.5 text-ink">
          <ShieldCheck aria-hidden className="size-4 text-brand" /> Safety instructions
        </h3>
        <ul className="space-y-2">
          {area.instructions.map((t) => (
            <li key={t.title} className="tile p-3 text-sm">
              <p className="font-semibold text-ink">{t.title}</p>
              <p className="mt-0.5 text-muted">{t.body}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
        <Link href={`/areas/${area.slug}?window=${windowDays}`} className="btn btn-primary flex-1">
          Area safety overview
        </Link>
        <Link href={`/?area=${area.slug}`} className="btn btn-secondary flex-1">
          Posts from {area.name}
        </Link>
      </div>
    </section>
  );
}
