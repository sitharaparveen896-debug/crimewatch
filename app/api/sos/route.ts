import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser, requireApiUser } from "@/lib/auth";
import { checkSameOrigin, clientIp, parseJson } from "@/lib/http";
import { pushSos } from "@/lib/push";
import { rateLimitAll, RATE_RULES } from "@/lib/rate-limit";
import { createSos, listSos } from "@/lib/sos-alerts";
import { spotSchema } from "@/lib/validation";

/** SOS was pressed. The person comes from the login, so nothing is asked; without a login it is sent all the same. */
export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const parsed = await parseJson(req, z.object({ spot: spotSchema.optional() }));
  if ("response" in parsed) return parsed.response;
  const user = await getCurrentUser();
  const limited = await rateLimitAll(
    user
      ? [[`sos:user:${user.id}`, RATE_RULES.sos]]
      : [
          [`sos:ip:${clientIp(req)}`, RATE_RULES.sosGuest],
          ["sos:guests", RATE_RULES.sosGuestGlobal],
        ],
  );
  if (limited) return limited;
  const alert = await createSos(user?.id ?? null, parsed.data.spot);
  after(() => pushSos(alert.id));
  return NextResponse.json({ ...alert, signedIn: user !== null }, { status: 201, headers: { "cache-control": "no-store" } });
}

/** Open alerts for staff; ?all=1 adds the finished ones. */
export async function GET(req: NextRequest) {
  const auth = await requireApiUser(["ADMIN", "POLICE"]);
  if (auth instanceof Response) return auth;
  return NextResponse.json({ alerts: await listSos(req.nextUrl.searchParams.get("all") === "1") }, { headers: { "cache-control": "private, no-store" } });
}