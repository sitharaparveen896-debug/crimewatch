"use client";

import dynamic from "next/dynamic";
import { MapBoundary } from "@/components/map/MapBoundary";
import type { AreaMiniMapProps } from "@/components/map/AreaMiniMapInner";

// MapLibre needs the browser, so it is only loaded in the browser.
const Inner = dynamic(() => import("@/components/map/AreaMiniMapInner"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-full w-full animate-pulse bg-tint" />,
});

export function AreaMiniMap(props: AreaMiniMapProps) {
  return (
    <MapBoundary>
      <Inner {...props} />
    </MapBoundary>
  );
}
