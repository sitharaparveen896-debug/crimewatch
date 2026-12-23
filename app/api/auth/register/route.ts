import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { BCRYPT_COST } from "@/lib/constants";
import { generateAlias } from "@/lib/ids";
import { checkSameOrigin, clientIp, jsonError, parseJson } from "@/lib/http";
import { rateLimitAll, RATE_RULES } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/validation";
import { startSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const limited = await rateLimitAll([
    [`register:${clientIp(req)}`, RATE_RULES.register],
    ["register:global", RATE_RULES.registerGlobal],
  ]);
  if (limited) return limited;

  const parsed = await parseJson(req, registerSchema);
  if ("response" in parsed) return parsed.response;
  const { name, email, password } = parsed.data;

  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return jsonError(409, "An account with this email already exists.", { fieldErrors: { email: "This email is already registered." } });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  // Self-registration always creates a citizen account. Admin and police
  // accounts are only assigned by an admin (SRS 2.6).
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const user = await db.user.create({
        data: { name, email, passwordHash, role: "USER", alias: generateAlias() },
        select: { id: true, alias: true, role: true },
      });
      await startSession(user.id, req);
      return NextResponse.json({ user: { alias: user.alias, role: user.role } }, { status: 201 });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const target = String(e.meta?.target ?? "");
        if (target.includes("email")) return jsonError(409, "An account with this email already exists.");
        continue; // alias collision — try another alias
      }
      throw e;
    }
  }
  return jsonError(500, "Could not create an account right now. Please try again.");
}
