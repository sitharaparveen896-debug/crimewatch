"use client";

import { divIcon } from "leaflet";
import type { ReactNode } from "react";
import { Marker } from "react-leaflet";

const icon = (colour: string) =>
  divIcon({
    className: "",
    iconSize: [30, 38],
    iconAnchor: [15, 37],
    popupAnchor: [0, -34],
    html: `<svg width="30" height="38" viewBox="0 0 30 38" aria-hidden="true"><path d="M15 1C7.3 1 1 7.2 1 14.8 1 25 15 37 15 37s14-12 14-22.2C29 7.2 22.7 1 15 1Z" fill="${/^#[0-9a-f]{6}$/i.test(colour) ? colour : "#0f665c"}" stroke="#fff" stroke-width="2"/><circle cx="15" cy="15" r="5" fill="#fff"/></svg>`,
  });

/** Map pin drawn as SVG, because Leaflet's default marker images do not survive bundling. */
export function PinMarker({ lat, lng, label, colour = "#c33d36", children }: { lat: number; lng: number; label: string; colour?: string; children?: ReactNode }) {
  return (
    <Marker position={[lat, lng]} icon={icon(colour)} title={label} alt={label}>
      {children}
    </Marker>
  );
}
