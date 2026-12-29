import { NextResponse, type NextRequest } from "next/server";
import { getSuggestions } from "@/lib/queries/feed";

/** Suggestions while typing. Public data only and the same for everyone, so the host may keep an answer for a few seconds. */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  return NextResponse.json(await getSuggestions(q), { headers: { "cache-control": "public, max-age=10, s-maxage=30" } });
}
