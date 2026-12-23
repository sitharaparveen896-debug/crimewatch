import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { MAX_UPLOAD_BYTES } from "@/lib/constants";

/**
 * Report image handling (FR-11, NFR-09):
 *   1. extension, declared MIME type and magic bytes must all agree on JPG, PNG or WebP
 *   2. at most 5 MB
 *   3. decoded and re-encoded by sharp: EXIF/GPS/XMP/ICC metadata is dropped,
 *      orientation is applied first so the photo still displays upright
 *   4. written as .webp under public/uploads/reports with a random name;
 *      the original bytes and filename are never stored or served
 */

type Kind = "jpeg" | "png" | "webp";

const EXTENSIONS: Record<string, Kind> = { jpg: "jpeg", jpeg: "jpeg", png: "png", webp: "webp" };
const MIME: Record<string, Kind> = { "image/jpeg": "jpeg", "image/jpg": "jpeg", "image/pjpeg": "jpeg", "image/png": "png", "image/webp": "webp" };

export const UPLOAD_PUBLIC_PREFIX = "/uploads/reports";
const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "reports");
const MAX_DIMENSION = 1600;

export class UploadError extends Error {}

function sniff(buf: Buffer): Kind | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

/** Validates and stores an uploaded image. Returns its public path. Throws UploadError with a user-facing reason. */
export async function saveReportImage(file: File): Promise<string> {
  if (file.size === 0) throw new UploadError("The selected image is empty.");
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError("Images must be 5 MB or smaller.");

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const byExt = EXTENSIONS[ext];
  const byMime = MIME[file.type.toLowerCase()];
  if (!byExt || !byMime) throw new UploadError("Only JPG, PNG or WebP images are accepted.");

  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.length > MAX_UPLOAD_BYTES) throw new UploadError("Images must be 5 MB or smaller.");
  const byBytes = sniff(buf);
  if (!byBytes || byBytes !== byExt || byBytes !== byMime) throw new UploadError("This file is not a valid JPG, PNG or WebP image.");

  let output: Buffer;
  try {
    // sharp drops all metadata unless .withMetadata()/.keepMetadata() is called.
    output = await sharp(buf, { limitInputPixels: 40_000_000, failOn: "error" })
      .rotate()
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new UploadError("This image could not be read. Try a different JPG, PNG or WebP file.");
  }

  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomBytes(16).toString("hex")}.webp`;
  await writeFile(path.join(UPLOAD_DIR, name), output, { flag: "wx" });
  return `${UPLOAD_PUBLIC_PREFIX}/${name}`;
}

/** Best-effort cleanup when the report insert fails after the image was written. */
export async function deleteReportImage(publicPath: string): Promise<void> {
  if (!publicPath.startsWith(`${UPLOAD_PUBLIC_PREFIX}/`)) return;
  const name = path.basename(publicPath);
  if (!/^[a-f0-9]{32}\.webp$/.test(name)) return;
  await unlink(path.join(UPLOAD_DIR, name)).catch(() => {});
}
