import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** Active categories with icon, colour and default safety tip (FR-20). */
export async function GET() {
  const categories = await db.category.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: { slug: true, name: true, icon: true, colour: true, safetyTip: true },
  });
  return NextResponse.json({ categories });
}
