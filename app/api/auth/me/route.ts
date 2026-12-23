import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

/** Current session user, or { user: null }. Email is returned only to its owner. */
export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}
