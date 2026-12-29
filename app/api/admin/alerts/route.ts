import { after, NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { alertSchema } from "@/lib/validation-admin";
import { pushDueAlerts } from "@/lib/push";

/** All alerts, including scheduled and expired ones (admin view). */
export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const alerts = await db.alert.findMany({ orderBy: { createdAt: "desc" }, include: { area: { select: { name: true, slug: true } } } });
  return NextResponse.json({ alerts }, { headers: { "cache-control": "no-store" } });
}

/** Publish an alert (FR-29, UC-08). Body: { title, body, severity, area ("" = city-wide), startsAt?, expiresAt } */
export async function POST(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, alertSchema);
  if ("response" in parsed) return parsed.response;
  const v = parsed.data;
  const area = v.area ? await db.area.findUnique({ where: { slug: v.area }, select: { id: true } }) : null;
  if (v.area && !area) return jsonError(400, "Please check the highlighted fields.", { fieldErrors: { area: "Choose an area from the list." } });
  const startsAt = v.startsAt ? new Date(v.startsAt) : new Date();
  const [alert] = await db.$transaction(async (tx) => {
    const a = await tx.alert.create({
      data: { title: v.title, body: v.body, severity: v.severity, areaId: area?.id ?? null, startsAt, expiresAt: new Date(v.expiresAt), createdById: auth.id },
      select: { id: true, expiresAt: true },
    });
    await tx.auditLog.create({ data: { actorId: auth.id, action: "ALERT_CREATED", targetType: "ALERT", targetId: a.id, details: JSON.stringify({ severity: v.severity, area: v.area || "city-wide" }) } });
    return [a];
  });
  after(pushDueAlerts);
  const active = startsAt <= new Date() && alert.expiresAt > new Date();
  return NextResponse.json(
    { id: alert.id, active, message: active ? "Alert published. It shows on the home page, map and area pages until it expires." : "Alert saved. It is not active now (check the start and expiry times)." },
    { status: 201 },
  );
}
