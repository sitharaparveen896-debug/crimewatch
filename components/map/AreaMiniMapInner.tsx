"use client";

import "leaflet/dist/leaflet.css";
import { useState } from "react";
import { Circle, MapContainer, TileLayer } from "react-leaflet";

export interface AreaMiniMapProps {
  lat: number;
  lng: number;
  radius: number;
  label: string;
  colour?: string;
}

/**
 * Area-level context map: a shaded circle for the neighbourhood, never a pin
 * for an incident or a reporter (Section 9, rule 3). Shows a notice if the
 * OpenStreetMap tiles cannot be loaded (NFR-15).
 */
export default function AreaMiniMapInner({ lat, lng, radius, label, colour = "#0d8571" }: AreaMiniMapProps) {
  const [tilesFailed, setTilesFailed] = useState(false);
  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={[lat, lng]}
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
      </MapContainer>
      {tilesFailed && (
        <p className="absolute inset-x-2 bottom-2 z-[500] rounded-lg bg-surface/95 px-3 py-2 text-xs text-muted shadow">
          Map tiles could not be loaded (offline?). The shaded circle shows the approximate {label} area.
        </p>
      )}
    </div>
  );
}
