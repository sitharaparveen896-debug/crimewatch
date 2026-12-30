import { apiFetch } from "@/lib/api-client";
import type { Pin } from "@/lib/pin";
import { straightRoute, type Fix, type WalkRoute } from "@/lib/walk";

/** Walking route, or a straight line when no route service answers. */
export async function findRoute(from: Pin, to: Pin): Promise<{ route: WalkRoute } | { error: string }> {
  const spot = ({ lat, lng }: Pin) => ({ lat, lng });
  const res = await apiFetch<{ route: WalkRoute | null }>("/api/directions", { method: "POST", json: { from: spot(from), to: spot(to) } });
  if (!res.ok && res.error.status === 400) return { error: res.error.error };
  return { route: (res.ok && res.data.route) || straightRoute(from, to) };
}

export const LOCATION_OFF = "Your location is off for this site. Allow it in the browser or phone settings, then try again.";
const NOT_FOUND = "Your location could not be found. Turn on Location in your phone, or move near a window, and try again.";

export const toFix = (p: GeolocationPosition): Fix => ({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.max(1, Math.round(p.coords.accuracy)), time: Date.now() });

export function findMe(): Promise<{ fix: Fix } | { error: string }> {
  return new Promise((done) => {
    if (!("geolocation" in navigator)) return done({ error: "This browser cannot share a location." });
    navigator.geolocation.getCurrentPosition(
      (p) => done({ fix: toFix(p) }),
      (e) => done({ error: e.code === e.PERMISSION_DENIED ? LOCATION_OFF : NOT_FOUND }),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 10_000 },
    );
  });
}
