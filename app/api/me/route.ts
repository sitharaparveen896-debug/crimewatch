import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireApiUser } from "@/lib/auth";
import { checkSameOrigin, parseJson } from "@/lib/http";
import { profileSchema } from "@/lib/validation";

/** Update own profile (FR-05). This is the private name; the public nickname has its own route. */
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
