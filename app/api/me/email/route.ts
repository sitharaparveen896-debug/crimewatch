import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { auditOp } from "@/lib/audit";
import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { checkSameOrigin, jsonError, parseJson } from "@/lib/http";
import { rateLimit, RATE_RULES } from "@/lib/rate-limit";
import { changeEmailSchema } from "@/lib/validation";

const CHECK = "Please check the highlighted fields.";

/** Change the login email. Needs the current password, so an unlocked device is not enough. */
export async function PUT(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, changeEmailSchema);
  if ("response" in parsed) return parsed.response;
  const limited = await rateLimit(`account:user:${auth.id}`, RATE_RULES.account);
  if (limited) return limited;

  const { email, password } = parsed.data;
  const row = await db.user.findUniqueOrThrow({ where: { id: auth.id }, select: { passwordHash: true } });
  if (!(await bcrypt.compare(password, row.passwordHash))) {
    return jsonError(400, CHECK, { fieldErrors: { password: "That is not your current password." } });
  }
  // Reserved for deleted accounts (see api/admin/users/[id]).
  if (email.endsWith("@deleted.invalid")) return jsonError(400, CHECK, { fieldErrors: { email: "Enter a valid email address." } });
  try {
    await db.$transaction([
      db.user.update({ where: { id: auth.id }, data: { email }, select: { id: true } }),
      auditOp({ actorId: auth.id, action: "EMAIL_CHANGED", targetType: "USER", targetId: auth.id }),
    ]);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return jsonError(409, CHECK, { fieldErrors: { email: "Another account already uses this email." } });
    }
    throw err;
  }
  return NextResponse.json({ email });
}
