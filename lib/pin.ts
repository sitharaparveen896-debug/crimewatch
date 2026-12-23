/**
 * Optional map pin on a report. It is always rounded to about 100 m, in the
 * browser and again on the server, so an exact address is never stored (NFR-12).
 */
export interface Pin {
  lat: number;
  lng: number;
}

/** A pin must be near the area it is filed under. */
export const MAX_PIN_KM = 15;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function roundPin(p: Pin): Pin {
  return { lat: round3(p.lat), lng: round3(p.lng) };
}

/** Form value, e.g. "9.982,76.299". */
export const formatPin = (p: Pin) => `${p.lat},${p.lng}`;

export function parsePin(raw: string): Pin | null {
  const m = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(raw.trim());
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? roundPin({ lat, lng }) : null;
}

export function distanceKm(a: Pin, b: Pin): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6371;
}

/** The closest area to a pin, or null when the pin is not in or around Kochi. */
export function nearestArea<T extends Pin>(areas: T[], pin: Pin): T | null {
  let best: T | null = null;
  let bestKm = MAX_PIN_KM;
  for (const a of areas) {
    const km = distanceKm(a, pin);
    if (km <= bestKm) {
      best = a;
      bestKm = km;
    }
  }
  return best;
}

/** Hands a pin from the safety map to the report form without putting it in a URL. */
export const PIN_HANDOFF_KEY = "cw-pin";
