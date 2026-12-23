import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { flagActionSchema } from "@/lib/validation-admin";

/** Resolve (action taken) or dismiss (no action needed) a flag (FR-19). */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/flags/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, flagActionSchema);
  if ("response" in parsed) return parsed.response;
  const { id } = await ctx.params;
  const flag = await db.flag.findUnique({ where: { id }, select: { id: true, status: true, targetType: true, targetId: true } });
  if (!flag) return jsonError(404, "Flag not found.");
  if (flag.status !== "OPEN") return jsonError(409, "This flag has already been handled.");
  const status = parsed.data.action === "resolve" ? "RESOLVED" : "DISMISSED";
  await db.$transaction([
    db.flag.update({ where: { id }, data: { status, resolvedAt: new Date() } }),
    auditOp({ actorId: auth.id, action: `FLAG_${status}`, targetType: "FLAG", targetId: id, details: { target: flag.targetType, targetId: flag.targetId, note: parsed.data.note ?? null } }),
  ]);
  return NextResponse.json({ ok: true, message: status === "RESOLVED" ? "Flag resolved." : "Flag dismissed." });
}
