import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { getPublicPost } from "@/lib/queries/feed";

/** Published post detail. Pending/rejected reports return 404 (Section 9). */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/reports/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  const post = await getPublicPost(id, user?.id ?? null);
  if (!post) return jsonError(404, "Post not found.");
  return NextResponse.json({ post });
}
