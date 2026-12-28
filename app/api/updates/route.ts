import { NextResponse } from "next/server";
import { getLiveUpdates } from "@/lib/queries/updates";

/** Public feed for the live strip. Shared by all visitors, so the host may keep it for a few seconds. */
export async function GET() {
  return NextResponse.json({ items: await getLiveUpdates() }, { headers: { "cache-control": "public, max-age=0, s-maxage=30" } });
}
