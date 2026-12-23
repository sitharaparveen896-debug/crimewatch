import { readFile } from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";

/**
 * Serves uploaded report images from public/uploads/reports.
 *
 * `next start` only serves files that were in public/ at build time, so images
 * uploaded later are served here. Only names this app generates
 * (32 hex chars + .webp) are accepted, which rules out path traversal and
 * serving anything that is not a re-encoded image (NFR-09).
 */
const NAME = /^[a-f0-9]{32}\.webp$/;
const DIR = path.join(process.cwd(), "public", "uploads", "reports");

export async function GET(_req: NextRequest, ctx: RouteContext<"/uploads/reports/[file]">) {
  const { file } = await ctx.params;
  if (!NAME.test(file)) return new Response("Not found", { status: 404 });
  let data: Buffer;
  try {
    data = await readFile(path.join(DIR, file));
  } catch {
    return new Response("Not found", { status: 404 });
  }
  return new Response(new Uint8Array(data), {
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
