import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { sendWalkLink } from "@/lib/contacts";
import { checkSameOrigin, parseJson } from "@/lib/http";
import { pushWalk } from "@/lib/push";
import { rateLimit, RATE_RULES } from "@/lib/rate-limit";

const schema = z.object({ link: z.string().regex(/^[\w-]{22}\.[\w-]{22}$/), contacts: z.array(z.string().max(40)).min(1).max(10) });

/** Sends a live walk link to chosen accounts. The person asked for it, so here the server does see the link. */
export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const limited = await rateLimit(`contacts:walk:${auth.id}`, RATE_RULES.contactWalk);
  if (limited) return limited;
  const parsed = await parseJson(req, schema);
  if ("response" in parsed) return parsed.response;
  const to = await sendWalkLink(auth, parsed.data.link, parsed.data.contacts);
  if (to.length) after(() => pushWalk(to, auth.name, parsed.data.link));
  return NextResponse.json({ sent: to.length });
}