/**
 * AC-04 / Section 9 rule 2, as pure functions shared by the server (which
 * enforces it on publish) and the review screen (which shows it live).
 */
import { localModerate, type ModerationFlag } from "@/lib/ai/local";

/** Fragments quoted in a flag's detail, e.g. "Phone number(s): 98470 12345, 0484 2345678" -> ["98470 12345", "0484 2345678"]. */
export function flagFragments(detail: string): string[] {
  const quoted = [...detail.matchAll(/["“']([^"”']{3,80})["”']/g)].map((m) => m[1]!);
  const afterColon = detail.includes(":") ? detail.slice(detail.indexOf(":") + 1) : "";
  const listed = afterColon.split(/[,;]/).map((s) => s.trim().replace(/^["“']|["”']$/g, ""));
  return [...new Set([...quoted, ...listed])].filter((s) => s.length >= 3 && /[a-z0-9]/i.test(s) && !/^\(?\d+ digits\)?$/i.test(s));
}

/**
 * Problems that block publication: anything the local checks still find in
 * the final text (personal data, identifying details, abuse, accusations
 * stated as fact, spam), plus any fragment the AI quoted as personal or
 * identifying that is still present.
 */
export function publicationBlockers(text: string, aiFlags: ModerationFlag[]): string[] {
  const problems = localModerate(text).flags.map((f) => f.detail);
  const lower = text.toLowerCase();
  for (const f of aiFlags) {
    if (f.type !== "personal_data" && f.type !== "identifying_details") continue;
    const still = flagFragments(f.detail).filter((frag) => lower.includes(frag.toLowerCase()));
    if (still.length) problems.push(`Still contains flagged detail: ${still.join(", ")}`);
  }
  return [...new Set(problems)];
}
