import type { NextRequest } from "next/server";
import { getImage, isImageName } from "@/lib/storage";

/**
 * Serves uploaded report images from Supabase Storage or the local folder
 * (see lib/storage.ts). Only names this app generates (32 hex chars + .webp)
 * are accepted, which rules out path traversal and serving anything that is
 * not a re-encoded image (NFR-09).
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/uploads/reports/[file]">) {
  const { file } = await ctx.params;
  const data = isImageName(file) ? await getImage(file) : null;
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(data, {
    headers: {
      "content-type": "image/webp",
      "content-length": String(data.length),
      // Names are random and never reused, so the content never changes.
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
