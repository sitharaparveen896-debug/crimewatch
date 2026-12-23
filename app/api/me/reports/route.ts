import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { getMyReports } from "@/lib/queries/my-reports";

/** Own submissions with their moderation status (FR-05). */
export async function GET() {
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  return NextResponse.json({ reports: await getMyReports(auth.id) });
}
