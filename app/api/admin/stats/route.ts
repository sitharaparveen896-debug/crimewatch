import { NextResponse, type NextRequest } from "next/server";
import { staffGuard } from "@/lib/admin/route";
import { getAdminStats } from "@/lib/queries/admin";

/** Dashboard metrics (FR-34). */
export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  return NextResponse.json(await getAdminStats(), { headers: { "cache-control": "no-store" } });
}
