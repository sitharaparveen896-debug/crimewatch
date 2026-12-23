import { NextResponse, type NextRequest } from "next/server";
import { staffGuard } from "@/lib/admin/route";
import { getAuditLog } from "@/lib/queries/admin";

/** Append-only audit log, newest first. ?page=&action=&target= */
export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, Math.min(1000, Number.parseInt(sp.get("page") ?? "1", 10) || 1));
  const action = /^[A-Z_]{1,60}$/.test(sp.get("action") ?? "") ? sp.get("action")! : "";
  const targetType = /^[A-Z_]{1,20}$/.test(sp.get("target") ?? "") ? sp.get("target")! : "";
  return NextResponse.json({ page, ...(await getAuditLog({ page, action, targetType })) }, { headers: { "cache-control": "no-store" } });
}
