import { z } from "zod";
import { parsePin } from "@/lib/pin";

/** Report submission (FR-07/FR-08). Shared by the /report form and POST /api/reports. */

const slug = z.string().trim().regex(/^[a-z0-9-]{1,60}$/, "Choose an option from the list.");

export const reportSchema = z.object({
  title: z.string().trim().min(8, "Give the concern a short title (at least 8 characters).").max(120, "Keep the title under 120 characters."),
  description: z
    .string()
    .trim()
    .min(30, "Describe what you noticed in at least 30 characters.")
    .max(3000, "Keep the description under 3000 characters."),
  category: slug,
  area: slug,
  /** Optional map pin, "lat,lng"; rounded to about 100 m. */
  pin: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || parsePin(v) !== null, "Place the pin on the map again.")
    .transform((v) => (v ? parsePin(v) : null)),
  /** <input type="datetime-local"> value, optional. Interpreted as local time. */
  observedAt: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => v === undefined || !Number.isNaN(Date.parse(v)), "Enter a valid date and time.")
    .refine((v) => v === undefined || Date.parse(v) <= Date.now() + 60 * 60 * 1000, "The time observed cannot be in the future.")
    .refine((v) => v === undefined || Date.parse(v) >= Date.now() - 366 * 86_400_000, "Only report things observed in the last year."),
  /** Admin-only, optional (FR-08). */
  contact: z
    .string()
    .trim()
    .max(120, "Keep contact details under 120 characters.")
    .optional()
    .transform((v) => (v ? v : undefined)),
  /** Logged-in users may choose not to link the report to their account. */
  anonymous: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === "true" || v === "on"),
});

export type ReportInput = z.infer<typeof reportSchema>;

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const ACCEPTED_IMAGE_EXT = ".jpg,.jpeg,.png,.webp";

/**
 * Normalise user-typed tracking codes: "cw 7kq2m9xd" -> "CW-7KQ2-M9XD".
 * Also finds the code inside pasted text such as "My code is CW-7KQ2-M9XD.".
 */
export function normaliseTrackingCode(raw: string): string | null {
  const upper = raw.slice(0, 500).toUpperCase();
  const found = /\bCW[\s\p{Pd}]*([A-HJ-NP-Z2-9]{4})[\s\p{Pd}]*([A-HJ-NP-Z2-9]{4})\b/u.exec(upper);
  if (found) return `CW-${found[1]}-${found[2]}`;
  const s = upper.replace(/[^A-Z0-9]/g, "");
  // The eight characters may themselves begin with CW.
  const body = s.length > 8 && s.startsWith("CW") ? s.slice(2) : s;
  if (!/^[A-HJ-NP-Z2-9]{8}$/.test(body)) return null;
  return `CW-${body.slice(0, 4)}-${body.slice(4)}`;
}
