import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { auditOp } from "@/lib/audit";
import { requireApiUser } from "@/lib/auth";
import { BCRYPT_COST, SESSION_COOKIE } from "@/lib/constants";
import { db } from "@/lib/db";
import { checkSameOrigin, jsonError, parseJson } from "@/lib/http";
import { rateLimit, RATE_RULES } from "@/lib/rate-limit";
import { hashToken } from "@/lib/session";
import { changePasswordSchema } from "@/lib/validation";

/** Change the password. Every other device is signed out; this one stays signed in. */
export async function PUT(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, changePasswordSchema);
  if ("response" in parsed) return parsed.response;
  const limited = await rateLimit(`account:user:${auth.id}`, RATE_RULES.account);
  if (limited) return limited;

  const { currentPassword, newPassword } = parsed.data;
  const row = await db.user.findUniqueOrThrow({ where: { id: auth.id }, select: { passwordHash: true } });
  if (!(await bcrypt.compare(currentPassword, row.passwordHash))) {
    return jsonError(400, "Please check the highlighted fields.", { fieldErrors: { currentPassword: "That is not your current password." } });
  }
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  await db.$transaction([
    db.user.update({ where: { id: auth.id }, data: { passwordHash }, select: { id: true } }),
    db.session.deleteMany({ where: { userId: auth.id, tokenHash: { not: hashToken(token) } } }),
    auditOp({ actorId: auth.id, action: "PASSWORD_CHANGED", targetType: "USER", targetId: auth.id }),
  ]);
  return NextResponse.json({ ok: true });
}
