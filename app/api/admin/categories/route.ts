import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditIn } from "@/lib/audit";
import { handleError, staffGuard } from "@/lib/admin/route";
import { parseJson } from "@/lib/http";
import { categorySchema } from "@/lib/validation-admin";

export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const categories = await db.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { reports: true } } } });
  return NextResponse.json({ categories });
}

/** Create a category (FR-21). */
export async function POST(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, categorySchema);
  if ("response" in parsed) return parsed.response;
  try {
    const c = await db.$transaction(async (tx) => {
      const max = await tx.category.aggregate({ _max: { sortOrder: true } });
      const created = await tx.category.create({ data: { ...parsed.data, sortOrder: (max._max.sortOrder ?? 0) + 1 }, select: { id: true } });
      await auditIn(tx, { actorId: auth.id, action: "CATEGORY_CREATED", targetType: "CATEGORY", targetId: created.id, details: { slug: parsed.data.slug } });
      return created;
    });
    return NextResponse.json({ id: c.id, message: "Category added." }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
