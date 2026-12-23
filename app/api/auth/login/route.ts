import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { BCRYPT_COST } from "@/lib/constants";
import { checkSameOrigin, clientIp, jsonError, parseJson } from "@/lib/http";
import { rateLimitAll, RATE_RULES } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation";
import { startSession } from "@/lib/auth";

// Compared against when the email is unknown, so response time does not
// reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync("timing-equaliser-not-a-password", BCRYPT_COST);

export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const parsed = await parseJson(req, loginSchema);
  if ("response" in parsed) return parsed.response;
  const { email, password } = parsed.data;

  // Per IP and per target account (the account key cannot be dodged by forging headers).
  const limited = await rateLimitAll([
    [`login:${clientIp(req)}`, RATE_RULES.login],
    [`login-account:${email}`, RATE_RULES.loginAccount],
  ]);
  if (limited) return limited;

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, isActive: true, alias: true, role: true },
  });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) return jsonError(401, "Invalid email or password.");
  if (!user.isActive) return jsonError(403, "This account has been deactivated. Contact an administrator.");

  await startSession(user.id, req);
  return NextResponse.json({ user: { alias: user.alias, role: user.role } });
}
