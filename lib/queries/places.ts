import "server-only";
import rows from "@/lib/places.json";
import { search } from "@/lib/search";

/** A named place from OpenStreetMap (scripts/build-places.mjs), rounded to about 100 m. */
export interface Place {
  name: string;
  /** Malayalam name, when OpenStreetMap has one. */
  ml: string;
  kind: string;
  lat: number;
  lng: number;
}

// Kept in the order of the file: localities and landmarks before roads and bus stops.
const PLACES = (rows as unknown as [string, string, number, number, string][]).map(([name, kind, lat, lng, ml]) => ({
  item: { name, ml, kind, lat, lng } satisfies Place,
  fields: [{ text: ml ? `${name} ${ml}` : name, weight: 1 }],
}));

const plain = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/** Places matching what was typed so far, best first. Nothing typed here leaves our server. */
export function findPlaces(q: string): Place[] {
  const wanted = plain(q);
  if (wanted.length < 2) return [];
  const closeness = (p: Place) => {
    const names = [plain(p.name), plain(p.ml)];
    return names.includes(wanted) ? 0 : names.some((n) => n.startsWith(wanted)) ? 1 : 2;
  };
  return search(q, PLACES)
    .hits.map((h) => ({ ...h, close: closeness(h.item) }))
    .sort((a, b) => a.close - b.close || b.score - a.score)
    .slice(0, 24)
    .map((h) => h.item);
}
