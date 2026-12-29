"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { Marker, Popup } from "maplibre-gl";
import { CONCERN_META, type ConcernLevel } from "@/lib/constants";
import { AreaCircles, BaseMap, CIRCLE_LAYER, useBaseMap } from "@/components/map/BaseMap";
import { DraftPin, PinMarker } from "@/components/map/PinMarker";
import { useT } from "@/lib/i18n/client";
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
  /** When true, the visitor is placing their own pin instead of opening areas. */
  placing: boolean;
  draft: Pin | null;
  onPlace: (pin: Pin) => void;
  pageScrolls?: boolean;
}

const FILL: Record<ConcernLevel, number> = { LOW: 0.22, MODERATE: 0.32, HIGH: 0.4, CRITICAL: 0.48 };

const describe = (a: MapArea) => `${a.name}: ${CONCERN_META[a.level].label} concern, ${a.count} reviewed report${a.count === 1 ? "" : "s"}`;

/** Moves to the selected area (e.g. picked from the list) without changing zoom much. */
function FlyToSelected({ area }: { area: MapArea | undefined }) {
  const map = useBaseMap()?.map;
  const lat = area?.lat;
  const lng = area?.lng;
  useEffect(() => {
    if (map && lat !== undefined && lng !== undefined) map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 12), duration: 700 });
  }, [map, lat, lng]);
  return null;
}

/** Opens an area when its circle is tapped, and names it on hover. */
function CircleEvents({ areas, placing, onSelect }: Pick<SafetyMapInnerProps, "areas" | "placing" | "onSelect">) {
  const map = useBaseMap()?.map;
  const t = useT();
  const tapped = useEffectEvent((id: unknown) => {
    if (!placing && typeof id === "string") onSelect(id);
  });
  const nameOf = useEffectEvent((id: unknown) => {
    const area = placing ? undefined : areas.find((a) => a.slug === id);
    return area ? t(describe(area)) : null;
  });
  useEffect(() => {
    if (!map) return;
    const tip = new Popup({ closeButton: false, closeOnClick: false, offset: 10 });
    const subs = [
      map.on("click", CIRCLE_LAYER, (e) => {
        if ((e.originalEvent.target as Element | null)?.closest(".maplibregl-marker")) return;
        tapped(e.features?.[0]?.properties.id);
      }),
      map.on("mousemove", CIRCLE_LAYER, (e) => {
        const text = nameOf(e.features?.[0]?.properties.id);
        map.getCanvas().style.cursor = text ? "pointer" : "";
        if (text) tip.setLngLat(e.lngLat).setText(text).addTo(map);
        else tip.remove();
      }),
      map.on("mouseleave", CIRCLE_LAYER, () => {
        map.getCanvas().style.cursor = "";
        tip.remove();
      }),
    ];
    return () => {
      subs.forEach((s) => s.unsubscribe());
      tip.remove();
    };
  }, [map]);
  return null;
}

/** Report count on the area centre: a real button, so areas can be opened from the keyboard. */
function CountMarker({ area, onSelect }: { area: MapArea; onSelect: (slug: string) => void }) {
  const map = useBaseMap()?.map;
  const { slug, lat, lng, count, level } = area;
  const t = useT();
  const label = t(describe(area));
  const open = useEffectEvent(() => onSelect(slug));
  useEffect(() => {
    if (!map) return;
    const el = document.createElement("button");
    el.type = "button";
    el.className = "map-count";
    el.style.backgroundColor = CONCERN_META[level].colour;
    el.textContent = String(count);
    el.addEventListener("click", () => open());
    const marker = new Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
    el.setAttribute("aria-label", label);
    return () => void marker.remove();
  }, [map, lat, lng, count, level, label]);
  return null;
}

/**
 * Area-level safety map: one shaded circle per neighbourhood, coloured by
 * concern level, on the area centre the admin configured. Pins are approximate
 * spots (about 100 m) that reporters chose and a moderator published.
 */
export default function SafetyMapInner({ areas, selected, onSelect, pins, placing, draft, onPlace, pageScrolls }: SafetyMapInnerProps) {
  const [bounds] = useState<[number, number, number, number]>(() => {
    const lats = areas.map((a) => a.lat);
    const lngs = areas.map((a) => a.lng);
    return areas.length ? [Math.min(...lngs) - 0.01, Math.min(...lats) - 0.01, Math.max(...lngs) + 0.01, Math.max(...lats) + 0.01] : [76.2, 9.88, 76.4, 10.12];
  });
  const circles = useMemo(
    () => areas.map((a) => ({ id: a.slug, lat: a.lat, lng: a.lng, radius: a.radius, colour: CONCERN_META[a.level].colour, opacity: FILL[a.level], selected: a.slug === selected })),
    [areas, selected],
  );

  return (
    <BaseMap
      bounds={bounds}
      pageScrolls={pageScrolls}
      className={placing ? "is-placing" : ""}
      label="Map of Kochi areas shaded by community concern level. The list view has the same information."
      offlineNote="The map background could not be loaded (offline?). Area circles still show concern levels, and the list view has the full details."
    >
      <AreaCircles areas={circles} />
      <CircleEvents areas={areas} placing={placing} onSelect={onSelect} />
      {areas.filter((a) => a.count > 0).map((a) => (
        <CountMarker key={a.slug} area={a} onSelect={onSelect} />
      ))}
      {pins.map((p) => (
        <PinMarker
          key={p.id}
          lat={p.lat}
          lng={p.lng}
          colour={p.colour}
          label={`${p.category}: ${p.title}`}
          popup={{ title: p.title, note: `${p.category}, approximate spot`, href: `/posts/${p.id}`, linkText: "Read the report" }}
        />
      ))}
      {placing && <DraftPin pin={draft} onPick={onPlace} />}
      <FlyToSelected area={areas.find((a) => a.slug === selected)} />
    </BaseMap>
  );
}
