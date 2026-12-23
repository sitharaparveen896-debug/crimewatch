import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditIn } from "@/lib/audit";
import { handleError, staffGuard } from "@/lib/admin/route";
import { parseJson } from "@/lib/http";
import { areaSchema } from "@/lib/validation-admin";

export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const areas = await db.area.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { reports: true } } } });
  return NextResponse.json({ areas });
}

/** Add a Kochi area with its map centre and radius. */
export async function POST(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, areaSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const area = await db.$transaction(async (tx) => {
      const a = await tx.area.create({ data: parsed.data, select: { id: true } });
      await auditIn(tx, { actorId: auth.id, action: "AREA_CREATED", targetType: "AREA", targetId: a.id, details: { slug: parsed.data.slug } });
      return a;
    });
    return NextResponse.json({ id: area.id, message: "Area added." }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
