import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { checkSameOrigin, parseJson } from "@/lib/http";
import { profileSchema } from "@/lib/validation";

/** Update own profile (FR-05). Only the private display name is editable; the public alias never changes. */
export async function PATCH(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;

  const parsed = await parseJson(req, profileSchema);
  if ("response" in parsed) return parsed.response;

  const user = await db.user.update({
    where: { id: auth.id },
    data: { name: parsed.data.name },
    select: { name: true, alias: true },
  });
  return NextResponse.json({ user });
}
