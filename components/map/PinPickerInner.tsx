"use client";

import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import { MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { PinMarker } from "@/components/map/PinMarker";
import type { Pin } from "@/lib/pin";

export interface PinPickerProps {
  pin: Pin | null;
  /** Where the map starts, normally the chosen area. */
  centre: Pin;
  onPick: (pin: Pin) => void;
}

function TapToPlace({ onPick }: Pick<PinPickerProps, "onPick">) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function Recentre({ lat, lng }: Pin) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng]);
  }, [map, lat, lng]);
  return null;
}

export default function PinPickerInner({ pin, centre, onPick }: PinPickerProps) {
  return (
    <MapContainer center={[centre.lat, centre.lng]} zoom={14} scrollWheelZoom={false} className="h-full w-full" aria-label="Tap the map to place a pin. Choosing an area in the form does the same job without a map.">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <TapToPlace onPick={onPick} />
      {!pin && <Recentre lat={centre.lat} lng={centre.lng} />}
      {pin && <PinMarker lat={pin.lat} lng={pin.lng} label="Your pin" />}
    </MapContainer>
  );
}
