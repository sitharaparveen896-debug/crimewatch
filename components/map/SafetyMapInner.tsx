"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Circle, MapContainer, Popup, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import { CONCERN_META, type ConcernLevel } from "@/lib/constants";
import { PinMarker } from "@/components/map/PinMarker";
import type { Pin } from "@/lib/pin";

export interface MapArea {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  radius: number;
  level: ConcernLevel;
  count: number;
}

export interface SafetyMapInnerProps {
  areas: MapArea[];
  selected: string | null;
  onSelect: (slug: string) => void;
  /** Published reports with an approximate pin. */
  pins: { id: string; title: string; category: string; colour: string; lat: number; lng: number }[];
  /** When true, a tap places the visitor's own pin instead of opening an area. */
  placing: boolean;
  draft: Pin | null;
  onPlace: (pin: Pin) => void;
}

function TapToPlace({ onPlace }: Pick<SafetyMapInnerProps, "onPlace">) {
  useMapEvents({ click: (e) => onPlace({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

const FILL: Record<ConcernLevel, number> = { LOW: 0.18, MODERATE: 0.28, HIGH: 0.36, CRITICAL: 0.45 };

/** Pans to the selected area (e.g. picked from the list) without changing zoom much. */
function FlyToSelected({ area }: { area: MapArea | undefined }) {
  const map = useMap();
  useEffect(() => {
    if (area) map.flyTo([area.lat, area.lng], Math.max(map.getZoom(), 13), { duration: 0.6 });
  }, [area, map]);
  return null;
}

/**
 * Area-level safety map: one shaded circle per neighbourhood, coloured by
 * concern level, on the area centre the admin configured. Pins are approximate
 * spots (about 100 m) that reporters chose and a moderator published.
 */
export default function SafetyMapInner({ areas, selected, onSelect, pins, placing, draft, onPlace }: SafetyMapInnerProps) {
  const [tilesFailed, setTilesFailed] = useState(false);
  const bounds = useMemo<LatLngBoundsExpression>(() => {
    const lats = areas.map((a) => a.lat);
    const lngs = areas.map((a) => a.lng);
    return [
      [Math.min(...lats) - 0.01, Math.min(...lngs) - 0.01],
      [Math.max(...lats) + 0.01, Math.max(...lngs) + 0.01],
    ];
  }, [areas]);
  const selectedArea = areas.find((a) => a.slug === selected);

  return (
    <div className="relative h-full w-full">
      <MapContainer
        bounds={bounds}
        scrollWheelZoom={false}
        className="h-full w-full"
        aria-label="Map of Kochi areas shaded by community concern level. The list view has the same information."
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{ tileerror: () => setTilesFailed(true) }}
        />
        {areas.map((a) => {
          const colour = CONCERN_META[a.level].colour;
          const isSel = a.slug === selected;
          return (
            <Circle
              key={a.slug}
              center={[a.lat, a.lng]}
              radius={a.radius}
              pathOptions={{
                color: isSel ? "#11232c" : colour,
                weight: isSel ? 4 : 2,
                fillColor: colour,
                fillOpacity: FILL[a.level],
              }}
              eventHandlers={{ click: () => !placing && onSelect(a.slug) }}
            >
              <Tooltip direction="top" sticky>
                <strong>{a.name}</strong>: {CONCERN_META[a.level].label} concern · {a.count} reviewed report{a.count === 1 ? "" : "s"}
              </Tooltip>
            </Circle>
          );
        })}
        {pins.map((p) => (
          <PinMarker key={p.id} lat={p.lat} lng={p.lng} colour={p.colour} label={`${p.category}: ${p.title}`}>
            <Popup>
              <strong>{p.title}</strong>
              <br />
              {p.category}, approximate spot
              <br />
              <Link href={`/posts/${p.id}`}>Read the report</Link>
            </Popup>
          </PinMarker>
        ))}
        {placing && <TapToPlace onPlace={onPlace} />}
        {draft && <PinMarker lat={draft.lat} lng={draft.lng} label="Your pin" />}
        <FlyToSelected area={selectedArea} />
      </MapContainer>
      {tilesFailed && (
        <p role="status" className="absolute inset-x-2 bottom-8 z-[500] rounded-lg bg-surface/95 px-3 py-2 text-xs text-muted shadow ring-1 ring-edge">
          Map tiles could not be loaded (offline?). Area circles still show concern levels, and the list view has the full details.
        </p>
      )}
    </div>
  );
}
