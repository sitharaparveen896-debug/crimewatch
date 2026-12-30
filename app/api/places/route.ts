import { NextResponse, type NextRequest } from "next/server";
import { findPlaces } from "@/lib/queries/places";

/** Places in and around Kochi while typing a location: ?q=. The list only changes with a new version of the site. */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  return NextResponse.json({ places: findPlaces(q) }, { headers: { "cache-control": "public, max-age=300, s-maxage=3600" } });
}
