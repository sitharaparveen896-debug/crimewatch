import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditIn } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { tipSchema } from "@/lib/validation-admin";

export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const tips = await db.safetyTip.findMany({ orderBy: [{ categoryId: "asc" }, { sortOrder: "asc" }], include: { category: { select: { name: true, slug: true } } } });
  return NextResponse.json({ tips });
}

/** Add a safety tip (FR-30). category "" = general tip. */
export async function POST(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, tipSchema);
  if ("response" in parsed) return parsed.response;
  const { category, ...rest } = parsed.data;
  const cat = category ? await db.category.findUnique({ where: { slug: category }, select: { id: true } }) : null;
  if (category && !cat) return jsonError(400, "Please check the highlighted fields.", { fieldErrors: { category: "Choose a category from the list." } });
  const tip = await db.$transaction(async (tx) => {
    const t = await tx.safetyTip.create({ data: { ...rest, categoryId: cat?.id ?? null }, select: { id: true } });
    await auditIn(tx, { actorId: auth.id, action: "TIP_CREATED", targetType: "TIP", targetId: t.id, details: { category: category || "general" } });
    return t;
  });
  return NextResponse.json({ id: tip.id, message: "Tip added." }, { status: 201 });
}
