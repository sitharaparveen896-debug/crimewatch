import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getNotifications } from "@/lib/queries/notifications";

/** Notifications for the header bell. Works logged out too (safety alerts only). */
export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ scope: user?.alias ?? "guest", items: await getNotifications(user) }, { headers: { "cache-control": "private, no-store" } });
}
