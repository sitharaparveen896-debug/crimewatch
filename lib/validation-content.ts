import { z } from "zod";
import { REACTION_TYPES } from "@/lib/constants";

export const commentSchema = z.object({
  body: z.string().trim().min(2, "Write at least 2 characters.").max(1000, "Comments can be at most 1000 characters."),
});

export const reactionSchema = z.object({
  type: z.enum(REACTION_TYPES),
});

export const flagSchema = z.object({
  targetType: z.enum(["REPORT", "COMMENT"]),
  targetId: z.string().regex(/^[a-z0-9]{10,40}$/i, "Invalid target."),
  reason: z.string().trim().min(5, "Please describe the problem in a few words.").max(500, "Keep the reason under 500 characters."),
});

export const FLAG_REASONS = [
  "Names or identifies a private person",
  "Contains a phone number, address or vehicle number",
  "States an allegation as fact",
  "Abusive or hateful language",
  "Spam or advertising",
  "Inaccurate or misleading",
] as const;
