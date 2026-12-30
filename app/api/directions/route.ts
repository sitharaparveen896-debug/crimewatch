import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkSameOrigin, clientIp, jsonError, parseJson } from "@/lib/http";
import { distanceKm } from "@/lib/pin";
import { rateLimitAll, RATE_RULES } from "@/lib/rate-limit";
import { MAX_WALK_KM, thinOut, type Point, type WalkRoute } from "@/lib/walk";

/** Free walking routes on OpenStreetMap data, run by FOSSGIS. */
const SERVICE = "https://routing.openstreetmap.de/routed-foot/route/v1/foot/";

const pin = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const schema = z.object({ from: pin, to: pin });
const answer = z.object({
  routes: z.array(z.object({ distance: z.number(), duration: z.number(), geometry: z.object({ coordinates: z.array(z.tuple([z.number(), z.number()])).min(2) }) })).min(1),
});

/**
 * Walking route between two spots; { route: null } when none is found. Sent as
 * POST, so the spots are not in any address or log, and nothing is stored. The
 * route service sees our server, not the visitor.
 */
export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const parsed = await parseJson(req, schema);
  if ("response" in parsed) return parsed.response;
  const { from, to } = parsed.data;
  if (distanceKm(from, to) > MAX_WALK_KM) return jsonError(400, "This is too far to walk. Choose a closer destination.");
  const limited = await rateLimitAll([
    [`directions:${clientIp(req)}`, RATE_RULES.directions],
    ["directions:global", RATE_RULES.directionsGlobal],
  ]);
  if (limited) return limited;

  const at = (p: { lat: number; lng: number }) => `${p.lng.toFixed(4)},${p.lat.toFixed(4)}`;
  let route: WalkRoute | null = null;
  try {
    const res = await fetch(`${SERVICE}${at(from)};${at(to)}?overview=full&geometries=geojson`, { headers: { "user-agent": "walking-route-client/1.0" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (res.ok) {
      const best = answer.parse(await res.json()).routes[0]!;
      // The service starts and ends on the nearest street, so the way to it is added.
      const points: Point[] = [[from.lng, from.lat], ...best.geometry.coordinates, [to.lng, to.lat]];
      route = { points: thinOut(points).map(([lng, lat]) => [Number(lng.toFixed(5)), Number(lat.toFixed(5))]), metres: Math.round(best.distance), seconds: Math.round(best.duration), straight: false };
    }
  } catch (err) {
    console.warn("Directions: no route.", err instanceof Error ? err.name : "");
  }
  return NextResponse.json({ route }, { headers: { "cache-control": "no-store" } });
}
