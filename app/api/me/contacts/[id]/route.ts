import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { removeContact } from "@/lib/contacts";
import { checkSameOrigin, jsonError } from "@/lib/http";

/** Removes a contact, or takes yourself off somebody else's list. */
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/me/contacts/[id]">) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!(await removeContact(auth.id, id))) return jsonError(404, "This contact was not found.");
  return NextResponse.json({ ok: true });
}