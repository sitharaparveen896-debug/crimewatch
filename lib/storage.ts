import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Where re-encoded report images live.
 *
 * - SUPABASE_URL and SUPABASE_SECRET_KEY set: a private Supabase Storage
 *   bucket (needed on Vercel, whose file system is not persistent).
 * - Otherwise: public/uploads/reports on this machine.
 *
 * The bucket is private; images are only served through
 * /uploads/reports/[file], so the storage address and key never reach a browser.
 */
export const REPORT_BUCKET = "report-images";
const DIR = path.join(process.cwd(), "public", "uploads", "reports");
const NAME = /^[a-f0-9]{32}\.webp$/;

function remote() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  return url && key ? { base: `${url}/storage/v1/object`, headers: { apikey: key, authorization: `Bearer ${key}` } } : null;
}

export function isImageName(name: string): boolean {
  return NAME.test(name);
}

export async function putImage(name: string, data: Buffer): Promise<void> {
  if (!isImageName(name)) throw new Error("Invalid image name.");
  const r = remote();
  if (!r) {
    await mkdir(DIR, { recursive: true });
    await writeFile(path.join(DIR, name), data, { flag: "wx" });
    return;
  }
  const res = await fetch(`${r.base}/${REPORT_BUCKET}/${name}`, {
    method: "POST",
    headers: { ...r.headers, "content-type": "image/webp", "x-upsert": "false" },
    body: new Uint8Array(data),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Image storage failed with status ${res.status}.`);
}

export async function getImage(name: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!isImageName(name)) return null;
  const r = remote();
  if (!r) return readFile(path.join(DIR, name)).then((b) => new Uint8Array(b), () => null);
  const res = await fetch(`${r.base}/authenticated/${REPORT_BUCKET}/${name}`, { headers: r.headers, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
}

/** Best effort: a leftover file is harmless, a failed moderation action is not. */
export async function removeImage(name: string): Promise<void> {
  if (!isImageName(name)) return;
  const r = remote();
  if (!r) {
    await unlink(path.join(DIR, name)).catch(() => {});
    return;
  }
  const res = await fetch(`${r.base}/${REPORT_BUCKET}/${name}`, { method: "DELETE", headers: r.headers, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res?.ok) console.error("Could not delete a report image from storage.", res?.status ?? "network error");
}
