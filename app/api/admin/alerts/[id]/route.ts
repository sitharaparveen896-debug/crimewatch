import { after, NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { alertSchema } from "@/lib/validation-admin";
import { pushDueAlerts } from "@/lib/push";

/** Edit an alert. Setting expiresAt in the past ends it immediately (FR-29). */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/alerts/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  const existing = await db.alert.findUnique({ where: { id }, select: { id: true, startsAt: true } });
  if (!existing) return jsonError(404, "Alert not found.");
  const parsed = await parseJson(req, alertSchema);
  if ("response" in parsed) return parsed.response;
  const v = parsed.data;
  const area = v.area ? await db.area.findUnique({ where: { slug: v.area }, select: { id: true } }) : null;
  if (v.area && !area) return jsonError(400, "Please check the highlighted fields.", { fieldErrors: { area: "Choose an area from the list." } });
  await db.$transaction([
    db.alert.update({
      where: { id },
      data: { title: v.title, body: v.body, severity: v.severity, areaId: area?.id ?? null, startsAt: v.startsAt ? new Date(v.startsAt) : existing.startsAt, expiresAt: new Date(v.expiresAt) },
    }),
    auditOp({ actorId: auth.id, action: "ALERT_UPDATED", targetType: "ALERT", targetId: id, details: { severity: v.severity, expiresAt: v.expiresAt } }),
  ]);
  after(pushDueAlerts);
  return NextResponse.json({ ok: true, message: "Alert updated." });
}

/** End an alert now (kept for history rather than deleted). */
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/admin/alerts/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  const existing = await db.alert.findUnique({ where: { id }, select: { id: true } });
  if (!existing) return jsonError(404, "Alert not found.");
  const now = new Date();
  await db.$transaction([
    db.alert.update({ where: { id }, data: { expiresAt: now } }),
    auditOp({ actorId: auth.id, action: "ALERT_ENDED", targetType: "ALERT", targetId: id }),
  ]);
  return NextResponse.json({ ok: true, message: "Alert ended. It no longer shows anywhere." });
}
