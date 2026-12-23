import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import { getTipsLibrary } from "@/lib/queries/tips";

/** Safety-tips library (FR-30). `?category=<slug>` narrows to one category. */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("category");
  const lib = await getTipsLibrary();
  if (slug) {
    const category = lib.categories.find((c) => c.slug === slug);
    if (!category) return jsonError(404, "Unknown category.");
    return NextResponse.json({ categories: [category], general: [] });
  }
  return NextResponse.json(lib);
}
