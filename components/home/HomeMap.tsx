"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { MapPin } from "lucide-react";
import { CONCERN_META } from "@/lib/constants";
import { MapBoundary } from "@/components/map/MapBoundary";
import { AreaPeek } from "@/components/map/AreaPeek";
import type { MapArea, SafetyMapInnerProps } from "@/components/map/SafetyMapInner";
import { usePinDrop } from "@/components/map/usePinDrop";

const SafetyMapInner = dynamic<SafetyMapInnerProps>(() => import("@/components/map/SafetyMapInner"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-full w-full bg-tint-hover" />,
});

/** The live safety map on the home screen. `areas` come sorted by concern, highest first. */
export function HomeMap({ areas, pins, children }: { areas: MapArea[]; pins: SafetyMapInnerProps["pins"]; children: ReactNode }) {
  const [selected, setSelected] = useState<string | null>(null);
  const pin = usePinDrop(areas);
  const box = useRef<HTMLDivElement>(null);
  const area = areas.find((a) => a.slug === selected);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="-mx-2 min-w-0 overflow-hidden bg-surface shadow-card sm:mx-0 sm:rounded-2xl">
        <div ref={box} className="relative h-[calc(100svh-34.25rem)] min-h-72 scroll-mt-20 lg:h-[34rem]">
          <MapBoundary>
            <SafetyMapInner areas={areas} pins={pins} selected={selected} onSelect={setSelected} placing={pin.placing} draft={pin.draft} onPlace={pin.place} pageScrolls />
          </MapBoundary>
          {area && !pin.placing && (
            <AreaPeek area={area} onClose={() => setSelected(null)}>
              <Link href={`/areas/${area.slug}`} className="btn btn-secondary shrink-0">
                View area
              </Link>
            </AreaPeek>
          )}
        </div>
        {pin.placing ? (
          <div className="space-y-2 p-3">
            <p role="status" className="min-h-[2.6rem] text-sm text-ink sm:min-h-0">
              {pin.message}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={pin.stop} className="btn btn-secondary">
                Cancel
              </button>
              <button type="button" onClick={pin.report} disabled={!pin.canReport} className="btn btn-report">
                Report here
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 p-3">
            <button type="button" onClick={pin.start} className="btn btn-report">
              <MapPin aria-hidden className="size-[18px]" /> Drop a pin
            </button>
            <Link href="/map" className="btn btn-secondary">
              Open full map
            </Link>
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-6">
        <section aria-labelledby="areas-h">
          <div className="flex items-center justify-between gap-2">
            <h2 id="areas-h" className="card-title text-ink">
              Highest concern
            </h2>
            <Link href="/map?view=list" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">
              All {areas.length} areas
            </Link>
          </div>
          <ul className="space-y-2">
            {areas.slice(0, 4).map((a) => (
              <li key={a.slug}>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(a.slug);
                    box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                  }}
                  aria-pressed={a.slug === selected}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl p-2 pr-3 text-left aria-pressed:ring-2 aria-pressed:ring-ink"
                  style={{ backgroundColor: `color-mix(in srgb, ${CONCERN_META[a.level].colour} 26%, white)` }}
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl font-display text-lg font-extrabold text-[#06141d] tabular-nums" style={{ backgroundColor: CONCERN_META[a.level].colour }}>
                    {a.count}
                    <span className="sr-only"> reports</span>
                  </span>
                  <span className="min-w-0 flex-1 truncate font-display text-lg font-bold text-ink">{a.name}</span>
                  <span className="text-sm font-semibold text-ink">{CONCERN_META[a.level].label}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        {children}
      </div>
    </div>
  );
}
