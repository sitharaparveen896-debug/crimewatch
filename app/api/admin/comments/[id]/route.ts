import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { commentActionSchema } from "@/lib/validation-admin";

/** Hide, show (release a held comment) or soft-delete a comment (FR-16, Section 9 rule 6). */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/comments/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, commentActionSchema);
  if ("response" in parsed) return parsed.response;
  const { id } = await ctx.params;
  const comment = await db.comment.findFirst({ where: { id, deletedAt: null }, select: { id: true, status: true } });
  if (!comment) return jsonError(404, "Comment not found.");

  const { action } = parsed.data;
  const data = action === "delete" ? { deletedAt: new Date() } : { status: action === "hide" ? "HIDDEN" : "VISIBLE" };
  // Acting on a comment resolves any open flags against it.
  await db.$transaction([
    db.comment.update({ where: { id }, data }),
    db.flag.updateMany({ where: { targetType: "COMMENT", targetId: id, status: "OPEN" }, data: { status: action === "show" ? "DISMISSED" : "RESOLVED", resolvedAt: new Date() } }),
    auditOp({ actorId: auth.id, action: `COMMENT_${action.toUpperCase()}`, targetType: "COMMENT", targetId: id, details: { from: comment.status } }),
  ]);
  const message = action === "delete" ? "Comment deleted." : action === "hide" ? "Comment hidden from the post." : "Comment is visible on the post.";
  return NextResponse.json({ ok: true, message });
}
