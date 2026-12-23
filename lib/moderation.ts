import "server-only";
import { db } from "@/lib/db";
import { localModerate, maxRisk, mergeFlags, type ModerationFlag, type ModerationResult } from "@/lib/ai/local";
import { claudeConfigured, claudeScreenComment } from "@/lib/ai/claude";

/**
 * Comment screening, step 1 (synchronous, FR-16/FR-36): the deterministic
 * local check decides whether the comment is shown or held, so posting a
 * comment never waits on a network call.
 */
export async function screenComment(text: string): Promise<ModerationResult> {
  return localModerate(text);
}

/**
 * Step 2 (after the response, only when Claude is configured): a second
 * opinion that can only make things stricter. A visible comment Claude rates
 * high-risk is moved to PENDING for a moderator; nothing is ever un-held.
 */
export async function escalateCommentScreening(commentId: string): Promise<void> {
  if (!claudeConfigured()) return;
  try {
    const comment = await db.comment.findUnique({ where: { id: commentId }, select: { body: true, status: true, aiFlags: true, aiRiskLevel: true } });
    if (!comment) return;
    const result = await claudeScreenComment(comment.body);
    const previous = JSON.parse(comment.aiFlags) as ModerationFlag[];
    const riskLevel = maxRisk((comment.aiRiskLevel as ModerationResult["riskLevel"]) ?? "low", result.riskLevel);
    await db.comment.update({
      where: { id: commentId },
      data: {
        aiFlags: JSON.stringify(mergeFlags(previous, result.flags)),
        aiRiskLevel: riskLevel,
        ...(riskLevel === "high" && comment.status === "VISIBLE" ? { status: "PENDING" } : {}),
      },
    });
  } catch (err) {
    console.warn(`[ai] Claude comment screening failed for ${commentId}; local result kept.`, err instanceof Error ? err.message : err);
  }
}
