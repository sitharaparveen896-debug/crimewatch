import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { addContact, listContacts, searchAccounts } from "@/lib/contacts";
import { checkSameOrigin, jsonError, parseJson } from "@/lib/http";
import { pushChosen } from "@/lib/push";
import { rateLimit, RATE_RULES } from "@/lib/rate-limit";

/** Own trusted contacts, and the people who chose this account. With ?q= the accounts to choose from. */
export async function GET(req: NextRequest) {
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const q = req.nextUrl.searchParams.get("q")?.trim().slice(0, 254);
  const headers = { "cache-control": "private, no-store" };
  if (q === undefined) return NextResponse.json(await listContacts(auth.id), { headers });
  const limited = await rateLimit(`contacts:search:${auth.id}`, RATE_RULES.contactSearch);
  if (limited) return limited;
  return NextResponse.json({ found: await searchAccounts(auth, q) }, { headers });
}

export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const limited = await rateLimit(`contacts:add:${auth.id}`, RATE_RULES.contactAdd);
  if (limited) return limited;
  const parsed = await parseJson(req, z.object({ label: z.string().trim().min(2).max(254) }));
  if ("response" in parsed) return parsed.response;
  const done = await addContact(auth, parsed.data.label);
  if ("error" in done) return jsonError(done.status, done.error);
  if (done.contactId) after(() => pushChosen(done.contactId!, auth.name));
  return NextResponse.json({ contact: done.contact }, { status: 201 });
}