"use client";

import { useMemo } from "react";
import { AreaCircles, BaseMap } from "@/components/map/BaseMap";
import { PinMarker } from "@/components/map/PinMarker";
import type { Pin } from "@/lib/pin";

export interface AreaMiniMapProps {
  lat: number;
  lng: number;
  radius: number;
  label: string;
  colour?: string;
  /** Approximate spot chosen by the reporter (staff screens only). */
  pin?: Pin;
}

/**
 * Area-level context map: a shaded circle for the neighbourhood, plus the
 * reporter's approximate pin on staff screens.
 */
export default function AreaMiniMapInner({ lat, lng, radius, label, colour = "#007a6c", pin }: AreaMiniMapProps) {
  const areas = useMemo(() => [{ id: label, lat, lng, radius, colour, opacity: 0.28 }], [label, lat, lng, radius, colour]);
  return (
    <BaseMap
      centre={pin ?? { lat, lng }}
      zoom={12.6}
      label={`Map of the ${label} area`}
      offlineNote={`The map background could not be loaded (offline?). The shaded circle shows the approximate ${label} area.`}
    >
      <AreaCircles areas={areas} />
      {pin && <PinMarker lat={pin.lat} lng={pin.lng} label="Approximate spot chosen by the reporter" />}
    </BaseMap>
  );
}
