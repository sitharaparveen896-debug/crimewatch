import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { handleError, staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { areaSchema } from "@/lib/validation-admin";

/** Edit or deactivate an area. Areas are never deleted, so historical posts keep their area. */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/areas/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!(await db.area.findUnique({ where: { id }, select: { id: true } }))) return jsonError(404, "Area not found.");
  const parsed = await parseJson(req, areaSchema);
  if ("response" in parsed) return parsed.response;
  try {
    await db.$transaction([
      db.area.update({ where: { id }, data: parsed.data }),
      auditOp({ actorId: auth.id, action: "AREA_UPDATED", targetType: "AREA", targetId: id, details: { slug: parsed.data.slug, isActive: parsed.data.isActive } }),
    ]);
    return NextResponse.json({ ok: true, message: parsed.data.isActive ? "Area saved." : "Area saved and hidden from filters and the map." });
  } catch (err) {
    return handleError(err);
  }
}
