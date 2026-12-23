import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { tipSchema } from "@/lib/validation-admin";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/tips/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!(await db.safetyTip.findUnique({ where: { id }, select: { id: true } }))) return jsonError(404, "Tip not found.");
  const parsed = await parseJson(req, tipSchema);
  if ("response" in parsed) return parsed.response;
  const { category, ...rest } = parsed.data;
  const cat = category ? await db.category.findUnique({ where: { slug: category }, select: { id: true } }) : null;
  if (category && !cat) return jsonError(400, "Please check the highlighted fields.", { fieldErrors: { category: "Choose a category from the list." } });
  await db.$transaction([
    db.safetyTip.update({ where: { id }, data: { ...rest, categoryId: cat?.id ?? null } }),
    auditOp({ actorId: auth.id, action: "TIP_UPDATED", targetType: "TIP", targetId: id }),
  ]);
  return NextResponse.json({ ok: true, message: "Tip saved." });
}

/** Tips are reference content, not user content, so they can be removed outright (the audit entry remains). */
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/admin/tips/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  const tip = await db.safetyTip.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!tip) return jsonError(404, "Tip not found.");
  await db.$transaction([
    db.safetyTip.delete({ where: { id } }),
    auditOp({ actorId: auth.id, action: "TIP_DELETED", targetType: "TIP", targetId: id, details: { title: tip.title } }),
  ]);
  return NextResponse.json({ ok: true, message: "Tip removed." });
}
