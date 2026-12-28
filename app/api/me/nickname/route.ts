import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { localModerate } from "@/lib/ai/local";
import { auditOp } from "@/lib/audit";
import { requireApiUser } from "@/lib/auth";
import { checkSameOrigin, jsonError, parseJson } from "@/lib/http";
import { rateLimit, RATE_RULES } from "@/lib/rate-limit";
import { isReservedNickname, nicknameSchema } from "@/lib/validation";

const refuse = (status: number, message: string) => jsonError(status, message, { fieldErrors: { nickname: message } });

/**
 * Change the public nickname (User.alias). Earlier posts and comments get the
 * new name too: otherwise someone else could take the old name and look like
 * their author. Reports sent without a link to the account are not touched.
 */
export async function PUT(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const limited = await rateLimit(`nickname:user:${auth.id}`, RATE_RULES.nickname);
  if (limited) return limited;
  const parsed = await parseJson(req, nicknameSchema);
  if ("response" in parsed) return parsed.response;
  const { nickname } = parsed.data;

  if (nickname === auth.alias) return NextResponse.json({ nickname });
  if (auth.role === "USER" && isReservedNickname(nickname)) return refuse(400, "This nickname could be mistaken for staff. Choose another one.");
  if (localModerate(nickname).riskLevel === "high") return refuse(400, "This nickname is not allowed. Choose another one.");
  const taken = await db.user.findFirst({ where: { alias: { equals: nickname, mode: "insensitive" }, id: { not: auth.id } }, select: { id: true } });
  if (taken) return refuse(409, "This nickname is taken. Choose another one.");

  try {
    await db.$transaction([
      db.user.update({ where: { id: auth.id }, data: { alias: nickname } }),
      db.report.updateMany({ where: { authorId: auth.id }, data: { alias: nickname } }),
      db.comment.updateMany({ where: { authorId: auth.id }, data: { alias: nickname } }),
      // Without the names: this log is permanent, and people can ask for their data to be erased.
      auditOp({ actorId: auth.id, action: "USER_NICKNAME_CHANGED", targetType: "USER", targetId: auth.id }),
    ]);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return refuse(409, "This nickname is taken. Choose another one.");
    throw e;
  }
  return NextResponse.json({ nickname });
}
