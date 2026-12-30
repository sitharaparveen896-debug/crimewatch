import { NextResponse, type NextRequest } from "next/server";
import { isLocale } from "@/lib/i18n/core";
import { getNearby } from "@/lib/queries/nearby";

/** Safety texts for all areas, in one language: ?lang=. For the Android app and the card inside it. Takes no location. */
export async function GET(req: NextRequest) {
  const lang = req.nextUrl.searchParams.get("lang");
  return NextResponse.json({ areas: await getNearby(isLocale(lang) ? lang : "en") }, { headers: { "cache-control": "public, max-age=60, s-maxage=60" } });
}
