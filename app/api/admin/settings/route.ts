import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auditOp } from "@/lib/audit";
import { staffGuard } from "@/lib/admin/route";
import { parseJson } from "@/lib/http";
import { thresholdsSchema } from "@/lib/validation-admin";
import { CONCERN_SETTINGS_KEY } from "@/lib/constants";
import { getConcernThresholds } from "@/lib/concern";

export async function GET(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  return NextResponse.json({ thresholds: await getConcernThresholds() });
}

/** Concern-level thresholds and default window (SRS 3.6: admin-configurable). */
export async function PATCH(req: NextRequest) {
  const auth = await staffGuard(req, ["ADMIN"]);
  if (auth instanceof Response) return auth;
  const parsed = await parseJson(req, thresholdsSchema);
  if ("response" in parsed) return parsed.response;
  const before = await getConcernThresholds();
  const value = JSON.stringify(parsed.data);
  await db.$transaction([
    db.setting.upsert({ where: { key: CONCERN_SETTINGS_KEY }, create: { key: CONCERN_SETTINGS_KEY, value }, update: { value } }),
    auditOp({ actorId: auth.id, action: "THRESHOLDS_UPDATED", targetType: "SETTING", targetId: CONCERN_SETTINGS_KEY, details: { before, after: parsed.data } }),
  ]);
  return NextResponse.json({ ok: true, thresholds: parsed.data, message: "Thresholds saved. Map levels update immediately." });
}
