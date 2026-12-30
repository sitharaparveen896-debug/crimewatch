import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkSameOrigin, clientIp, parseJson } from "@/lib/http";
import { createLiveWalk, sealedText } from "@/lib/live-walk";
import { rateLimitAll, RATE_RULES } from "@/lib/rate-limit";

const schema = z.object({ data: sealedText });

/** Starts sharing a walk. The data is encrypted on the phone. */
export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const parsed = await parseJson(req, schema);
  if ("response" in parsed) return parsed.response;
  const limited = await rateLimitAll([
    [`walk:${clientIp(req)}`, RATE_RULES.walk],
    ["walk:global", RATE_RULES.walkGlobal],
  ]);
  if (limited) return limited;
  return NextResponse.json(await createLiveWalk(parsed.data.data), { status: 201, headers: { "cache-control": "no-store" } });
}
