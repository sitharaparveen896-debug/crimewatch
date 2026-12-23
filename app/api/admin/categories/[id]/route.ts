import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { handleError, staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { categorySchema } from "@/lib/validation-admin";

/**
 * Rename, re-weight or deactivate a category (FR-21). Deactivated categories
 * disappear from filters and the report form; historical posts stay readable.
 */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/categories/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!(await db.category.findUnique({ where: { id }, select: { id: true } }))) return jsonError(404, "Category not found.");
  const parsed = await parseJson(req, categorySchema);
  if ("response" in parsed) return parsed.response;
  try {
    await db.$transaction([
      db.category.update({ where: { id }, data: parsed.data }),
      auditOp({ actorId: auth.id, action: "CATEGORY_UPDATED", targetType: "CATEGORY", targetId: id, details: { slug: parsed.data.slug, isActive: parsed.data.isActive, severityWeight: parsed.data.severityWeight } }),
    ]);
    return NextResponse.json({ ok: true, message: "Category saved." });
  } catch (err) {
    return handleError(err);
  }
}
