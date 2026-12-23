import { NextResponse, type NextRequest } from "next/server";
import { staffGuard } from "@/lib/admin/route";
import { listReferrals, POLICE_FILTERS, type PoliceFilter } from "@/lib/queries/police";

/** Referred reports only, read-only, no reporter identity (FR-35). ?status=open|RECEIVED|UNDER_REVIEW|CLOSED|all */
export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["POLICE"]);
  if (auth instanceof Response) return auth;
  const s = req.nextUrl.searchParams.get("status") ?? "open";
  const filter = ((POLICE_FILTERS as readonly string[]).includes(s) ? s : "open") as PoliceFilter;
  return NextResponse.json({ filter, referrals: await listReferrals(filter) }, { headers: { "cache-control": "no-store" } });
}
