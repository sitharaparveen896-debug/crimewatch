"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { LngLatBounds, Marker, type GeoJSONSource } from "maplibre-gl";
import { LocateFixed, Route } from "lucide-react";
import { AreaCircles, BaseMap, useBaseMap } from "@/components/map/BaseMap";
import { PinMarker } from "@/components/map/PinMarker";
import { CONCERN_META, type ConcernLevel } from "@/lib/constants";
import { useT } from "@/lib/i18n/client";
import type { Pin } from "@/lib/pin";
import type { Point } from "@/lib/walk";

export interface WalkArea extends Pin {
  slug: string;
  name: string;
  radius: number;
  level: ConcernLevel;
}
export interface WalkMapProps {
  areas?: WalkArea[];
  dest: Pin | null;
  route?: Point[];
  /** No street route: drawn dashed. */
  straight?: boolean;
  trail?: Point[];
  me: Pin | null;
  meLabel: string;
  /** Tapping the map chooses the destination. */
  onPick?: (pin: Pin) => void;
  /** The map moves along with the person. */
  follow?: boolean;
}

const NONE: Point[] = [];

function Line({ id, points, colour, width, dashed = false }: { id: string; points: Point[]; colour: string; width: number; dashed?: boolean }) {
  const ctx = useBaseMap();
  useEffect(() => {
    if (!ctx) return;
    const { map } = ctx;
    const data = { type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: points } };
    const source = map.getSource<GeoJSONSource>(id);
    if (source) {
      source.setData(data);
    } else {
      const names = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
      const layout = { "line-cap": "round", "line-join": "round" } as const;
      map.addSource(id, { type: "geojson", data });
      map.addLayer({ id: `${id}-edge`, type: "line", source: id, layout, paint: { "line-color": "#ffffff", "line-width": width + 4 } }, names);
      map.addLayer({ id, type: "line", source: id, layout, paint: { "line-color": colour, "line-width": width } }, names);
    }
    map.setPaintProperty(id, "line-dasharray", dashed ? [0.5, 2] : undefined);
  }, [ctx, id, points, colour, width, dashed]);
  return null;
}

function Me({ lat, lng, label }: Pin & { label: string }) {
  const map = useBaseMap()?.map;
  const t = useT();
  useEffect(() => {
    if (!map) return;
    const el = document.createElement("div");
    el.className = "walk-me";
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", t(label));
    const marker = new Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
    return () => void marker.remove();
  }, [map, lat, lng, label, t]);
  return null;
}

function Picker({ onPick }: { onPick: (pin: Pin) => void }) {
  const map = useBaseMap()?.map;
  const pick = useEffectEvent(onPick);
  useEffect(() => {
    if (!map) return;
    const tap = map.on("click", (e) => pick({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    return () => tap.unsubscribe();
  }, [map]);
  return null;
}

/** Shows the whole route, or keeps the person in the middle until the map is moved by hand. */
function Camera({ me, dest, route, follow }: { me: Pin | null; dest: Pin | null; route: Point[]; follow: boolean }) {
  const map = useBaseMap()?.map;
  const [mode, setMode] = useState<"me" | "all" | "free">(follow ? "me" : "all");
  const still = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!map) return;
    const free = map.on("dragstart", () => setMode("free"));
    return () => free.unsubscribe();
  }, [map]);

  useEffect(() => {
    if (!map || mode !== "me" || !me) return;
    map.easeTo({ center: [me.lng, me.lat], zoom: Math.max(map.getZoom(), 15.5), duration: still ? 0 : 700 });
  }, [map, mode, me, still]);

  useEffect(() => {
    if (!map || mode !== "all") return;
    const spots: Point[] = [...route, ...(dest ? [[dest.lng, dest.lat] as Point] : []), ...(me && route.length === 0 ? [[me.lng, me.lat] as Point] : [])];
    if (!spots.length) return;
    const box = spots.reduce((b, p) => b.extend(p), new LngLatBounds(spots[0], spots[0]));
    map.fitBounds(box, { padding: { top: 72, right: 48, bottom: 64, left: 56 }, maxZoom: 15.5, duration: still ? 0 : 700 });
    // Not on every new location: only when the route or the destination changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, mode, route, dest]);

  if (!me && !route.length) return null;
  const button = "grid size-12 place-items-center rounded-full bg-white text-ink shadow-lg ring-1 ring-edge-strong hover:bg-tint aria-pressed:bg-[#1b63c4] aria-pressed:text-white";
  return (
    <div className="absolute top-2.5 right-2.5 z-10 flex gap-2 lg:right-16">
      {me && (
        <button type="button" onClick={() => setMode("me")} aria-pressed={mode === "me"} aria-label={follow ? "Follow on the map" : "Show the current location"} className={button}>
          <LocateFixed aria-hidden className="size-6" />
        </button>
      )}
      {route.length > 0 && (
        <button type="button" onClick={() => setMode("all")} aria-pressed={mode === "all"} aria-label="Show the whole route" className={button}>
          <Route aria-hidden className="size-6" />
        </button>
      )}
    </div>
  );
}

/** Route, walked way, destination and the person, on top of the concern areas. */
export default function WalkMapInner({ areas, dest, route = NONE, straight = false, trail = NONE, me, meLabel, onPick, follow = false }: WalkMapProps) {
  const circles = useMemo(() => (areas ?? []).map((a) => ({ id: a.slug, lat: a.lat, lng: a.lng, radius: a.radius, colour: CONCERN_META[a.level].colour, opacity: 0.14 })), [areas]);
  return (
    <BaseMap centre={me ?? dest ?? { lat: 9.9816, lng: 76.2999 }} zoom={me || dest ? 14 : 12} label="Map of the walk" offlineNote="The map background could not be loaded (offline?). The route and the timer still work.">
      {areas && <AreaCircles areas={circles} />}
      <Line id="walk-route" points={route} colour="#1b63c4" width={6} dashed={straight} />
      <Line id="walk-trail" points={trail} colour="#007a6c" width={5} />
      {dest && <PinMarker lat={dest.lat} lng={dest.lng} label="Destination" colour="#cf1f6f" />}
      {me && <Me lat={me.lat} lng={me.lng} label={meLabel} />}
      {onPick && <Picker onPick={onPick} />}
      <Camera key={String(follow)} me={me} dest={dest} route={route} follow={follow} />
    </BaseMap>
  );
}
