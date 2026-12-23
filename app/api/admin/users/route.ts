import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { auditIn } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { createUserSchema } from "@/lib/validation-admin";
import { BCRYPT_COST, type Role } from "@/lib/constants";
import { randomInt } from "node:crypto";

export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const users = await db.user.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, alias: true, role: true, isActive: true, createdAt: true, _count: { select: { reports: true, comments: true } } },
  });
  return NextResponse.json({ users }, { headers: { "cache-control": "no-store" } });
}

const ALIAS_PREFIX: Record<Role, string> = { USER: "Citizen", ADMIN: "Moderator", POLICE: "Officer" };

/** Create an account. Police and admin accounts are only ever created here, never self-registered (SRS 2.6). */
export async function POST(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, createUserSchema);
  if ("response" in parsed) return parsed.response;
  const { name, email, password, role } = parsed.data;
  if (await db.user.findUnique({ where: { email }, select: { id: true } })) {
    return jsonError(409, "An account with this email already exists.", { fieldErrors: { email: "This email is already registered." } });
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const user = await db.$transaction(async (tx) => {
        const u = await tx.user.create({ data: { name, email, passwordHash, role, alias: `${ALIAS_PREFIX[role]}-${randomInt(1000, 10000)}` }, select: { id: true, alias: true } });
        await auditIn(tx, { actorId: auth.id, action: "USER_CREATED", targetType: "USER", targetId: u.id, details: { role } });
        return u;
      });
      return NextResponse.json({ id: user.id, alias: user.alias, message: `${role === "POLICE" ? "Police" : role === "ADMIN" ? "Admin" : "Citizen"} account created as ${user.alias}.` }, { status: 201 });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && !String(e.meta?.target ?? "").includes("email")) continue;
      throw e;
    }
  }
  return jsonError(500, "Could not create the account. Please try again.");
}
