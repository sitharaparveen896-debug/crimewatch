import { z } from "zod";
import { cleanPhone } from "@/lib/sos";

/** Shared zod schemas. Imported by both Route Handlers and client forms. */

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email is too long.")
  .pipe(z.email("Enter a valid email address."));

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password is too long.");

export const nameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters.")
  .max(60, "Name must be at most 60 characters.");

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const profileSchema = z.object({
  name: nameSchema,
});

/** Empty, or a mobile number; becomes digits with the country code. */
export const phoneSchema = z.object({
  phone: z
    .string()
    .trim()
    .max(24)
    .transform((v, ctx) => {
      if (!v) return "";
      const phone = cleanPhone(v);
      if (!phone) ctx.addIssue({ code: "custom", message: "Enter a mobile number with 10 digits, or with the country code, such as +971." });
      return phone ?? z.NEVER;
    }),
});

/** Location of the phone, with its accuracy in metres. */
export const spotSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), acc: z.number().min(0).max(1_000_000) });

export const nicknameSchema = z.object({
  nickname: z
    .string()
    .trim()
    .transform((v) => v.normalize("NFKC").replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(3, "Nickname must be at least 3 characters.")
        .max(20, "Nickname must be at most 20 characters.")
        // English and Malayalam only, so nobody can copy a name with look-alike letters.
        .regex(/^[A-Za-z0-9\u0D00-\u0D7F _-]+$/, "Use letters, numbers, spaces, - and _ only.")
        .regex(/[A-Za-z\u0D00-\u0D7F]/, "Use at least one letter.")
        .refine((v) => !/\d{7}/.test(v.replace(/[ _-]/g, "")), "Do not put a phone number in your nickname."),
    ),
});

/** Names that would make a citizen look like staff or the site itself. */
export function isReservedNickname(nickname: string): boolean {
  return /admin|moderat|officer|police|official|crimewatch|anonymous|deleteduser/i.test(nickname.replace(/[ _-]/g, ""));
}

export const changeEmailSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your current password.").max(128),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password.").max(128),
    newPassword: passwordSchema,
  })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: "Choose a password you are not using now." });

/** Only allow same-site relative redirect targets after login. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}
