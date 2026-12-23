import { z } from "zod";
import { ALERT_SEVERITIES, POLICE_STATUSES, ROLES } from "@/lib/constants";
import { emailSchema, nameSchema } from "@/lib/validation";

/** Zod schemas for admin and police mutations (NFR-07). */

const trimmed = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(min, min <= 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be at most ${max} characters.`);

const slug = z.string().trim().regex(/^[a-z0-9-]{1,60}$/, "Choose a valid option.");

export const reportActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("publish"),
    title: trimmed(8, 120, "Title"),
    publishedSummary: trimmed(20, 400, "Public summary"),
    description: trimmed(30, 3000, "Description"),
    category: slug,
    area: slug,
    removeImage: z.boolean().optional().default(false),
    removePin: z.boolean().optional().default(false),
  }),
  z.object({ action: z.literal("reject"), reason: trimmed(5, 500, "Reason") }),
  z.object({ action: z.literal("request_changes"), note: trimmed(5, 500, "Note to the reporter") }),
  z.object({ action: z.literal("escalate"), note: trimmed(3, 500, "Escalation note") }),
  z.object({ action: z.literal("unpublish"), reason: trimmed(5, 500, "Reason") }),
  z.object({ action: z.literal("delete"), reason: trimmed(5, 500, "Reason") }),
  z.object({ action: z.literal("merge"), intoId: z.string().regex(/^[a-z0-9]{10,40}$/i, "Choose the report to merge into.") }),
  z.object({ action: z.literal("dismiss_duplicates") }),
  z.object({ action: z.literal("reanalyze") }),
]);
export type ReportAction = z.infer<typeof reportActionSchema>;

export const referSchema = z.object({ note: trimmed(10, 1000, "Referral note") });

export const commentActionSchema = z.object({ action: z.enum(["hide", "show", "delete"]) });
export const flagActionSchema = z.object({ action: z.enum(["resolve", "dismiss"]), note: z.string().trim().max(500).optional() });

const isoDate = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Enter a valid date and time.");

export const alertSchema = z
  .object({
    title: trimmed(5, 120, "Title"),
    body: trimmed(10, 1000, "Message"),
    severity: z.enum(ALERT_SEVERITIES),
    area: z.union([slug, z.literal("")]).default(""),
    startsAt: z.union([isoDate, z.literal("")]).default(""),
    expiresAt: isoDate,
  })
  .refine((v) => !v.startsAt || Date.parse(v.expiresAt) > Date.parse(v.startsAt), { path: ["expiresAt"], message: "Expiry must be after the start time." });

const hex = z.string().trim().regex(/^#[0-9a-f]{6}$/i, "Use a colour like #1d4ed8.");
const lat = z.coerce.number().min(9.5, "Latitude must be in the Kochi region.").max(10.5, "Latitude must be in the Kochi region.");
const lng = z.coerce.number().min(75.9, "Longitude must be in the Kochi region.").max(76.8, "Longitude must be in the Kochi region.");

export const areaSchema = z.object({
  name: trimmed(2, 60, "Name"),
  slug,
  latitude: lat,
  longitude: lng,
  radiusMeters: z.coerce.number().int().min(200, "Radius must be at least 200 m.").max(5000, "Radius must be at most 5000 m."),
  description: z.string().trim().max(300).default(""),
  isActive: z.boolean().default(true),
});

export const CATEGORY_ICONS = ["pill", "users", "alert", "shield", "bag", "megaphone", "car", "dots"] as const;
export const categorySchema = z.object({
  name: trimmed(2, 60, "Name"),
  slug,
  icon: z.enum(CATEGORY_ICONS),
  colour: hex,
  severityWeight: z.coerce.number().min(0.5, "Weight must be between 0.5 and 5.").max(5, "Weight must be between 0.5 and 5."),
  safetyTip: trimmed(10, 400, "Safety tip"),
  isActive: z.boolean().default(true),
});

export const tipSchema = z.object({
  title: trimmed(3, 100, "Title"),
  body: trimmed(10, 600, "Tip"),
  category: z.union([slug, z.literal("")]).default(""),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const createUserSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: z.string().min(10, "Use at least 10 characters.").max(200),
  role: z.enum(ROLES),
});

export const updateUserSchema = z.object({
  role: z.enum(ROLES).optional(),
  isActive: z.boolean().optional(),
});

export const thresholdsSchema = z
  .object({
    moderate: z.coerce.number().min(0.5).max(100),
    high: z.coerce.number().min(0.5).max(100),
    critical: z.coerce.number().min(0.5).max(100),
    windowDays: z.coerce.number().int().refine((v) => [7, 30, 90].includes(v), "Window must be 7, 30 or 90 days."),
  })
  .refine((v) => v.moderate < v.high && v.high < v.critical, { path: ["high"], message: "Thresholds must increase: moderate < high < critical." });

export const insightActionSchema = z.object({ action: z.enum(["approve", "unapprove"]) });
export const generateInsightSchema = z.object({ area: slug });

export const policeUpdateSchema = z
  .object({
    policeStatus: z.enum(POLICE_STATUSES).optional(),
    policeNote: z.string().trim().max(2000, "Note must be at most 2000 characters.").optional(),
  })
  .refine((v) => v.policeStatus !== undefined || v.policeNote !== undefined, { message: "Nothing to update." });

export const resubmitSchema = z.object({
  title: trimmed(8, 120, "Title"),
  description: trimmed(30, 3000, "Description"),
});
