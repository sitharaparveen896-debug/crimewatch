"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import { Map as MapLibreMap, NavigationControl, setWorkerUrl, type GeoJSONSource, type MapOptions } from "maplibre-gl";
import type { Pin } from "@/lib/pin";
import { useT } from "@/lib/i18n/client";

// MapLibre cannot find its worker file once bundled, so point it at the emitted asset.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

/** OpenFreeMap: OpenStreetMap data, no key or account needed. */
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const OFFLINE_STYLE: NonNullable<MapOptions["style"]> = { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#dff1f5" } }] };

/** `styled` goes up each time a style finishes loading, which is when layers must be added again. */
const MapContext = createContext<{ map: MapLibreMap; styled: number } | null>(null);
export const useBaseMap = () => use(MapContext);

/** MapLibre writes these itself, so they are translated in place. */
const CONTROL_TEXTS: [selector: string, english: string][] = [
  [".maplibregl-canvas", "Map"],
  [".maplibregl-ctrl-zoom-in", "Zoom in"],
  [".maplibregl-ctrl-zoom-out", "Zoom out"],
  [".maplibregl-ctrl-attrib-button", "Toggle attribution"],
];

interface Props {
  /** Starting view: a centre and zoom, or bounds as [west, south, east, north]. Later changes are ignored. */
  centre?: Pin;
  zoom?: number;
  bounds?: [number, number, number, number];
  label: string;
  /** Shown if the map background cannot be loaded (NFR-15). */
  offlineNote: string;
  className?: string;
  /** One finger scrolls the page and two move the map. For a map in the middle of a scrolling page. */
  pageScrolls?: boolean;
  children?: ReactNode;
}

export function BaseMap({ centre, zoom, bounds, label, offlineNote, className = "", pageScrolls = false, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef({ centre, zoom, bounds, pageScrolls });
  const [ctx, setCtx] = useState<{ map: MapLibreMap; styled: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const { centre: c, zoom: z, bounds: b, pageScrolls: ps } = start.current;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: box.current,
        style: STYLE_URL,
        ...(b ? { bounds: b, fitBoundsOptions: { padding: { top: 40, right: 56, bottom: 40, left: 28 } } } : { center: c ? [c.lng, c.lat] : undefined, zoom: z }),
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        scrollZoom: false,
        cooperativeGestures: ps,
      });
    } catch (e) {
      console.warn("Map could not start", e); // no WebGL: the rest of the page still works
      const t = setTimeout(() => setFailed(true), 0);
      return () => clearTimeout(t);
    }
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    // On phones on the left, because the SOS and assistant buttons float on the right.
      map.addControl(new NavigationControl({ showCompass: false }), window.matchMedia("(max-width: 1023px)").matches ? "top-left" : "top-right");

    let loaded = false;
    map.on("style.load", () => {
      loaded = true;
      setCtx((s) => ({ map, styled: (s?.map === map ? s.styled : 0) + 1 }));
    });
    map.on("error", () => {
      setFailed(true);
      if (loaded) return;
      loaded = true;
      map.setStyle(OFFLINE_STYLE); // circles and pins still work on a plain background
    });
    map.on("idle", () => {
      setReady(true);
      if (map.getSource("openmaptiles") && map.areTilesLoaded()) setFailed(false);
    });
    return () => {
      setCtx(null);
      setReady(false);
      map.remove();
    };
  }, []);

  const t = useT();
  useEffect(() => {
    for (const [selector, english] of CONTROL_TEXTS) {
      const el = box.current?.querySelector(selector);
      if (!el) continue;
      el.setAttribute("aria-label", t(english));
      if (el.hasAttribute("title")) el.setAttribute("title", t(english));
    }
    const help = box.current?.querySelector(".maplibregl-cooperative-gesture-screen .maplibregl-mobile-message");
    if (help) help.textContent = t("Use two fingers to move the map");
  }, [ctx, t]);

  return (
    <div className={`relative h-full w-full ${className}`} role="region" aria-label={label} data-map={ready || failed ? "ready" : "loading"}>
      <div ref={box} className="h-full w-full" />
      {ctx && <MapContext value={ctx}>{children}</MapContext>}
      {failed && (
        <p role="status" className="absolute inset-x-2 bottom-10 z-10 rounded-xl bg-surface/95 px-3 py-2 text-xs text-muted shadow ring-1 ring-edge">
          {offlineNote}
        </p>
      )}
    </div>
  );
}

export interface CircleArea extends Pin {
  id: string;
  radius: number;
  colour: string;
  opacity: number;
  selected?: boolean;
}

const EARTH_M = 6_371_000;

function circleRing({ lat, lng, radius }: CircleArea): [number, number][] {
  const dLat = (radius / EARTH_M) * (180 / Math.PI);
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  return Array.from({ length: 65 }, (_, i) => {
    const a = ((i % 64) / 64) * 2 * Math.PI;
    return [lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)];
  });
}

export const CIRCLE_LAYER = "area-fill";

/** Shaded neighbourhood circles, drawn under the map's own place names. */
export function AreaCircles({ areas }: { areas: CircleArea[] }) {
  const ctx = useBaseMap();
  useEffect(() => {
    if (!ctx) return;
    const { map } = ctx;
    const data = {
      type: "FeatureCollection" as const,
      features: areas.map((a) => ({
        type: "Feature" as const,
        properties: { id: a.id, colour: a.colour, opacity: a.opacity, selected: a.selected ?? false },
        geometry: { type: "Polygon" as const, coordinates: [circleRing(a)] },
      })),
    };
    const source = map.getSource<GeoJSONSource>("areas");
    if (source) {
      source.setData(data);
      return;
    }
    map.addSource("areas", { type: "geojson", data });
    const names = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
    map.addLayer({ id: CIRCLE_LAYER, type: "fill", source: "areas", paint: { "fill-color": ["get", "colour"], "fill-opacity": ["get", "opacity"] } }, names);
    map.addLayer(
      {
        id: "area-line",
        type: "line",
        source: "areas",
        paint: { "line-color": ["case", ["get", "selected"], "#0d2230", ["get", "colour"]], "line-width": ["case", ["get", "selected"], 4, 2.5] },
      },
      names,
    );
  }, [ctx, areas]);
  return null;
}
