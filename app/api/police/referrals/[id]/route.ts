import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { getReferral } from "@/lib/queries/police";
import { policeUpdateSchema } from "@/lib/validation-admin";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/police/referrals/[id]">) {
  const auth = await staffGuard(req, ["POLICE"]);
  if (auth instanceof Response) return auth;
  const referral = await getReferral((await ctx.params).id);
  if (!referral) return jsonError(404, "Referral not found.");
  return NextResponse.json(referral, { headers: { "cache-control": "no-store" } });
}

/**
 * Internal status and note (UC-07). The only thing police can change; there
 * are no public-content controls. The note is never shown to the public or
 * the reporter.
 */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/police/referrals/[id]">) {
  const auth = await staffGuard(req, ["POLICE"]);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  const parsed = await parseJson(req, policeUpdateSchema);
  if ("response" in parsed) return parsed.response;
  const referral = await db.referral.findFirst({ where: { id, report: { deletedAt: null } }, select: { id: true, policeStatus: true } });
  if (!referral) return jsonError(404, "Referral not found.");
  const { policeStatus, policeNote } = parsed.data;
  await db.$transaction([
    db.referral.update({
      where: { id },
      data: { ...(policeStatus ? { policeStatus } : {}), ...(policeNote !== undefined ? { policeNote: policeNote || null } : {}) },
    }),
    auditOp({ actorId: auth.id, action: "REFERRAL_UPDATED", targetType: "REFERRAL", targetId: id, details: { from: referral.policeStatus, to: policeStatus ?? referral.policeStatus, noteChanged: policeNote !== undefined } }),
  ]);
  return NextResponse.json({ ok: true, message: "Saved." });
}
