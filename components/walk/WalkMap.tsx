"use client";

import dynamic from "next/dynamic";
import { MapBoundary } from "@/components/map/MapBoundary";
import type { WalkMapProps } from "@/components/walk/WalkMapInner";

const Inner = dynamic(() => import("@/components/walk/WalkMapInner"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-full w-full animate-pulse bg-tint" />,
});

export function WalkMap(props: WalkMapProps) {
  return (
    <div className="-mx-2 h-[46svh] min-h-72 overflow-hidden bg-tint sm:mx-0 sm:rounded-2xl lg:sticky lg:top-24 lg:h-[calc(100svh-8rem)]">
      <MapBoundary>
        <Inner {...props} />
      </MapBoundary>
    </div>
  );
}
