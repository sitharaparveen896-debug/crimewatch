import { after, NextResponse, type NextRequest } from "next/server";
import { staffGuard, handleError } from "@/lib/admin/route";
import { referReport } from "@/lib/admin/moderation";
import { parseJson } from "@/lib/http";
import { referSchema } from "@/lib/validation-admin";
import { pushReferral } from "@/lib/push";

/** Refer a published report to the police viewer (UC-06). Body: { note } */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/admin/reports/[id]/refer">) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, referSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const result = await referReport((await ctx.params).id, auth.id, parsed.data.note);
    after(() => pushReferral(result.referralId));
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
