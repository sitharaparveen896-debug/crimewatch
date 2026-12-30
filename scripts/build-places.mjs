/**
 * Builds lib/places.json: named places in and around Kochi from OpenStreetMap
 * (ODbL, credited on the maps), so typing a location needs no outside service.
 * Run again to refresh: node scripts/build-places.mjs
 *
 * Homes, schools and hostels are left out on purpose. Positions are rounded to
 * about 100 m, like every pin (lib/pin.ts).
 */
import { writeFileSync } from "node:fs";

const BOX = "(9.80,76.15,10.22,76.50)";
/** Tag, accepted values and the label. The first match wins, and earlier kinds are listed first. */
const KINDS = [
  ["place", "suburb|neighbourhood|quarter|locality|village|town|island|hamlet", "Locality"],
  ["railway", "station|halt", "Station"],
  ["amenity", "bus_station", "Bus stand"],
  ["amenity", "ferry_terminal", "Boat jetty"],
  ["amenity", "hospital", "Hospital"],
  ["amenity", "police", "Police station"],
  ["amenity", "college|university", "College"],
  ["amenity", "marketplace", "Market"],
  ["shop", "mall", "Shopping centre"],
  ["amenity", "cinema", "Cinema"],
  ["leisure", "park|stadium", "Park or stadium"],
  ["natural", "beach", "Beach"],
  ["tourism", "attraction|museum", "Landmark"],
  ["amenity", "place_of_worship", "Place of worship"],
  ["highway", "trunk|primary|secondary|tertiary|unclassified|residential", "Road"],
  ["highway", "bus_stop", "Bus stop"],
].map(([tag, values, kind]) => ({ tag, values: values.split("|"), kind }));
const SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const round = (n) => Math.round(n * 1000) / 1000;
const seen = new Map(); // name -> places already kept
const out = [];

/** One request for everything: the free servers turn away visitors who send many. */
async function load() {
  const tags = [...new Set(KINDS.map((k) => k.tag))];
  const parts = tags.map((t) => `nwr["${t}"~"^(${KINDS.filter((k) => k.tag === t).flatMap((k) => k.values).join("|")})$"]["name"]${BOX};`);
  const body = new URLSearchParams({ data: `[out:json][timeout:50];(${parts.join("")});out tags center;` });
  for (const server of SERVERS) {
    try {
      const res = await fetch(server, { method: "POST", headers: { "user-agent": "places-build/1.0" }, body, signal: AbortSignal.timeout(55_000) });
      if (res.ok) return (await res.json()).elements;
      console.log(server, res.status);
    } catch (err) {
      console.log(server, err.cause?.code ?? err.name);
    }
  }
  throw new Error("No server answered. Try again later.");
}

const loaded = await load();
const kindOf = (e) => KINDS.find((k) => k.values.includes(e.tags[k.tag]))?.kind;

for (const { kind } of KINDS) {
  const elements = loaded.filter((e) => kindOf(e) === kind);  let kept = 0;
  for (const e of elements) {
    const name = (e.tags["name:en"] ?? e.tags.name).trim().replace(/\s+/g, " ");
    const lat = round(e.lat ?? e.center?.lat);
    const lng = round(e.lon ?? e.center?.lon);
    if (!/[a-z]/i.test(name) || name.length < 3 || name.length > 70 || /harijan/i.test(name) || !lat || !lng) continue;
    // Roads come in many pieces and stops in pairs: one entry per name within 2 km.
    const key = name.toLowerCase();
    const same = seen.get(key) ?? [];
    if (same.some((p) => Math.hypot(p[0] - lat, p[1] - lng) < 0.018)) continue;
    seen.set(key, [...same, [lat, lng]]);
    out.push([name, kind, lat, lng, e.tags["name:ml"] ?? ""]);
    kept++;
  }
  console.log(kind, elements.length, "->", kept);
}

if (out.length < 500) throw new Error(`Only ${out.length} places: not saved.`);
writeFileSync(new URL("../lib/places.json", import.meta.url), `[\n${out.map((p) => JSON.stringify(p)).join(",\n")}\n]\n`);
console.log("saved", out.length);
