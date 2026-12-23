"use client";

import "leaflet/dist/leaflet.css";
import { useState } from "react";
import { Circle, MapContainer, TileLayer } from "react-leaflet";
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
 * reporter's approximate pin on staff screens. Shows a notice if the
 * OpenStreetMap tiles cannot be loaded (NFR-15).
 */
export default function AreaMiniMapInner({ lat, lng, radius, label, colour = "#0d8571", pin }: AreaMiniMapProps) {
  const [tilesFailed, setTilesFailed] = useState(false);
  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={pin ? [pin.lat, pin.lng] : [lat, lng]}
        zoom={14}
        scrollWheelZoom={false}
        className="h-full w-full"
        attributionControl
        aria-label={`Map of the ${label} area`}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{ tileerror: () => setTilesFailed(true) }}
        />
        <Circle center={[lat, lng]} radius={radius} pathOptions={{ color: colour, fillColor: colour, fillOpacity: 0.2, weight: 2 }} />
        {pin && <PinMarker lat={pin.lat} lng={pin.lng} label="Approximate spot chosen by the reporter" />}
      </MapContainer>
      {tilesFailed && (
        <p className="absolute inset-x-2 bottom-2 z-[500] rounded-lg bg-surface/95 px-3 py-2 text-xs text-muted shadow">
          Map tiles could not be loaded (offline?). The shaded circle shows the approximate {label} area.
        </p>
      )}
    </div>
  );
}
