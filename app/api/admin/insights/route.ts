import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { jsonError, parseJson } from "@/lib/http";
import { generateInsightSchema } from "@/lib/validation-admin";
import { generateAreaInsight } from "@/lib/ai/insights";

/** Latest insights per area, approved or not (admin view). */
export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const insights = await db.areaInsight.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { area: { select: { name: true, slug: true } } } });
  return NextResponse.json({ insights: insights.map((i) => ({ ...i, content: JSON.parse(i.content) })) }, { headers: { "cache-control": "no-store" } });
}

/** Generate a new (unapproved) insight for an area (FR-39). Body: { area: slug } */
export async function POST(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, generateInsightSchema);
  if ("response" in parsed) return parsed.response;
  const area = await db.area.findUnique({ where: { slug: parsed.data.area }, select: { id: true, name: true } });
  if (!area) return jsonError(404, "Area not found.");
  const result = await generateAreaInsight(area.id);
  if (!result) return jsonError(404, "Area not found.");
  await audit({ actorId: auth.id, action: "INSIGHT_GENERATED", targetType: "INSIGHT", targetId: result.id, details: { area: parsed.data.area, source: result.source, fallbackReason: result.fallbackReason } });
  return NextResponse.json(
    { id: result.id, source: result.source, message: `${result.source === "CLAUDE" ? "Claude" : "Local"} insight drafted for ${area.name}. Review it, then approve to show it on the area page.` },
    { status: 201 },
  );
}
