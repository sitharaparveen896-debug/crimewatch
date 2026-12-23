import { randomInt, randomBytes } from "node:crypto";

/** Public alias such as "Citizen-4821". Uniqueness is enforced by the DB. */
export function generateAlias(): string {
  return `Citizen-${randomInt(1000, 10000)}`;
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

/** Tracking code like "CW-7KQ2-M9XD" for anonymous status checks (FR-12). */
export function generateTrackingCode(): string {
  const bytes = randomBytes(8);
  let s = "";
  for (let i = 0; i < 8; i++) s += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `CW-${s.slice(0, 4)}-${s.slice(4)}`;
}
