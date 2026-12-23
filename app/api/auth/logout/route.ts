import { NextResponse, type NextRequest } from "next/server";
import { checkSameOrigin } from "@/lib/http";
import { endSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  await endSession();
  return NextResponse.json({ ok: true });
}
