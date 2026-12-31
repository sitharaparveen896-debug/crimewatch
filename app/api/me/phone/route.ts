import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { checkSameOrigin, parseJson } from "@/lib/http";
import { phoneSchema } from "@/lib/validation";

/** Optional phone number for SOS alerts; empty removes it. */
export async function PUT(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, phoneSchema);
  if ("response" in parsed) return parsed.response;
  await db.user.update({ where: { id: auth.id }, data: { phone: parsed.data.phone || null } });
  return NextResponse.json({ ok: true });
}