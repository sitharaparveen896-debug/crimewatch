"use client";

import { useEffect } from "react";
import { BaseMap, useBaseMap } from "@/components/map/BaseMap";
import { DraftPin } from "@/components/map/PinMarker";
import type { Pin } from "@/lib/pin";

export interface PinPickerProps {
  pin: Pin | null;
  /** Where the map starts, normally the chosen area. */
  centre: Pin;
  onPick: (pin: Pin) => void;
}

/** Follows the chosen area until a pin is placed. */
function Recentre({ lat, lng }: Pin) {
  const map = useBaseMap()?.map;
  useEffect(() => {
    map?.jumpTo({ center: [lng, lat] });
  }, [map, lat, lng]);
  return null;
}

/** Moves the map to a pin that was set outside it, by choosing a place in the form. */
function KeepInView({ lat, lng }: Pin) {
  const map = useBaseMap()?.map;
  useEffect(() => {
    if (map && !map.getBounds().contains([lng, lat])) map.jumpTo({ center: [lng, lat] });
  }, [map, lat, lng]);
  return null;
}

export default function PinPickerInner({ pin, centre, onPick }: PinPickerProps) {
  return (
    <BaseMap
      centre={pin ?? centre}
      zoom={13}
      label="Map for placing a pin. Choosing an area in the form does the same job without a map."
      offlineNote="The map background could not be loaded (offline?). You can choose an area in the form instead."
    >
      {!pin && <Recentre lat={centre.lat} lng={centre.lng} />}
      {pin && <KeepInView lat={pin.lat} lng={pin.lng} />}
      <DraftPin pin={pin} start={centre} onPick={onPick} />
    </BaseMap>
  );
}
