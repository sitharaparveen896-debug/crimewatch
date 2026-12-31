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

const ask = (options: PositionOptions) => new Promise<Fix | "denied" | "failed">((done) => navigator.geolocation.getCurrentPosition((p) => done(toFix(p)), (e) => done(e.code === e.PERMISSION_DENIED ? "denied" : "failed"), options));

/** The exact location, else a rough one. Always ends, also when the phone's question is never answered. */
export async function findMe(): Promise<{ fix: Fix } | { error: string }> {
  if (!("geolocation" in navigator)) return { error: "This browser cannot share a location." };
  const search = async () => {
    const exact = await ask({ enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 });
    return exact === "failed" ? ask({ enableHighAccuracy: false, timeout: 8_000, maximumAge: 5 * 60_000 }) : exact;
  };
  const found = await Promise.race([search(), new Promise<"failed">((done) => setTimeout(() => done("failed"), 25_000))]);
  if (typeof found === "object") return { fix: found };
  return { error: found === "denied" ? LOCATION_OFF : NOT_FOUND };
}