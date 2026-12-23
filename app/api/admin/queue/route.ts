import { NextResponse, type NextRequest } from "next/server";
import { staffGuard } from "@/lib/admin/route";
import { getQueue, parseQueueFilters } from "@/lib/queries/admin";

/** Moderation queue with AI triage (FR-32). ?view=open|flagged|all|<STATUS>&category=&area=&q= */
export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const filters = parseQueueFilters(Object.fromEntries(req.nextUrl.searchParams));
  const { items, total } = await getQueue(filters);
  return NextResponse.json({ filters, total, items }, { headers: { "cache-control": "no-store" } });
}
