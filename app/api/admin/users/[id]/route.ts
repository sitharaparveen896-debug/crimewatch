import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { generateAlias } from "@/lib/ids";
import { removePicture } from "@/lib/profile-picture";
import { updateUserSchema } from "@/lib/validation-admin";

async function otherActiveAdmins(excludeId: string) {
  return db.user.count({ where: { role: "ADMIN", isActive: true, id: { not: excludeId } } });
}

/** Change role or deactivate. Deactivating ends the user's sessions at once (FR-03). */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/users/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  const parsed = await parseJson(req, updateUserSchema);
  if ("response" in parsed) return parsed.response;
  const user = await db.user.findUnique({ where: { id }, select: { id: true, role: true, isActive: true, email: true } });
  if (!user || user.email.endsWith("@deleted.invalid")) return jsonError(404, "User not found.");
  if (id === auth.id) return jsonError(400, "You cannot change your own role or deactivate yourself.");
  const { role, isActive } = parsed.data;
  const losesAdmin = user.role === "ADMIN" && ((role && role !== "ADMIN") || isActive === false);
  if (losesAdmin && (await otherActiveAdmins(id)) === 0) return jsonError(400, "At least one active admin account must remain.");

  await db.$transaction([
    db.user.update({ where: { id }, data: { ...(role ? { role } : {}), ...(isActive !== undefined ? { isActive } : {}) } }),
    // A role change or deactivation must take effect immediately, not at session expiry.
    ...(role !== undefined && role !== user.role) || isActive === false ? [db.session.deleteMany({ where: { userId: id } })] : [],
    auditOp({ actorId: auth.id, action: "USER_UPDATED", targetType: "USER", targetId: id, details: { from: { role: user.role, isActive: user.isActive }, to: parsed.data } }),
  ]);
  return NextResponse.json({ ok: true, message: isActive === false ? "Account deactivated and signed out." : "Account updated." });
}

/**
 * Delete a user's personal data on request (NFR-13). The account row is
 * anonymised rather than removed so audit entries keep a valid actor:
 * name, nickname, email, password and picture are wiped, sessions end, their reports are
 * detached (becoming anonymous) and any admin-only contact details are erased.
 */
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/admin/users/[id]">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  const user = await db.user.findUnique({ where: { id }, select: { id: true, role: true, email: true } });
  if (!user || user.email.endsWith("@deleted.invalid")) return jsonError(404, "User not found.");
  if (id === auth.id) return jsonError(400, "You cannot delete your own account here.");
  if (user.role === "ADMIN" && (await otherActiveAdmins(id)) === 0) return jsonError(400, "At least one active admin account must remain.");

  // A nickname the user chose may identify them, so it is replaced everywhere.
  let alias = generateAlias();
  for (let i = 0; i < 8 && (await db.user.findUnique({ where: { alias }, select: { id: true } })); i++) alias = generateAlias();

  await db.$transaction([
    db.session.deleteMany({ where: { userId: id } }),
    db.report.updateMany({ where: { authorId: id }, data: { alias, authorId: null, optionalContact: null } }),
    db.comment.updateMany({ where: { authorId: id }, data: { alias } }),
    db.user.update({
      where: { id },
      data: { name: "Deleted user", alias, email: `deleted-${id}@deleted.invalid`, passwordHash: `!disabled-${randomBytes(16).toString("hex")}`, isActive: false },
    }),
    auditOp({ actorId: auth.id, action: "USER_DATA_DELETED", targetType: "USER", targetId: id, details: { role: user.role } }),
  ]);
  await removePicture(id);
  return NextResponse.json({ ok: true, message: "Personal data deleted. Their posts and comments stay under a new anonymous alias." });
}
