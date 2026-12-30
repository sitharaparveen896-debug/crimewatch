import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { claudeReply } from "@/lib/ai/assistant";
import { claudeConfigured } from "@/lib/ai/claude";
import { localReply, understand } from "@/lib/assistant/answer";
import { MAX_HISTORY, MAX_QUESTION } from "@/lib/assistant/types";
import { checkSameOrigin, clientIp, parseJson } from "@/lib/http";
import { isLocale } from "@/lib/i18n/core";
import { rateLimit, rateLimitAll, RATE_RULES } from "@/lib/rate-limit";

export const maxDuration = 60;

const schema = z.object({
  question: z.string().trim().min(1, "Type a question first.").max(MAX_QUESTION, `Please keep it under ${MAX_QUESTION} characters.`),
  /** Only the area's name is sent. The nearest area is worked out on the device. */
  area: z.string().max(60).default(""),
  lang: z.string().max(5).default("en"),
  history: z.array(z.object({ question: z.string().max(MAX_QUESTION), answer: z.string().max(800) })).max(MAX_HISTORY).default([]),
});

/** Safety assistant. Nothing that is asked here is stored. */
export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const parsed = await parseJson(req, schema);
  if ("response" in parsed) return parsed.response;
  const limited = await rateLimitAll([
    [`assistant:${clientIp(req)}`, RATE_RULES.assistant],
    ["assistant:global", RATE_RULES.assistantGlobal],
  ]);
  if (limited) return limited;

  const { question, area, lang, history } = parsed.data;
  const situation = await understand(question, area);
  let reply = localReply(situation);
  // An urgent question is answered at once. Over the daily limit, the prepared answers go on.
  if (!reply.urgent && claudeConfigured() && !(await rateLimit("assistant:claude", RATE_RULES.assistantClaude))) {
    try {
      reply = await claudeReply(question, history, situation, reply, isLocale(lang) ? lang : "en");
    } catch (err) {
      console.warn("Assistant: Claude failed, prepared answer used.", err instanceof Error ? err.name : "");
    }
  }
  return NextResponse.json(reply, { headers: { "cache-control": "no-store" } });
}
