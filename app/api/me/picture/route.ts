import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { MAX_UPLOAD_BYTES } from "@/lib/constants";
import { checkSameOrigin, jsonError } from "@/lib/http";
import { getPictureFile, PicturesUnavailable, removePicture, setPicture } from "@/lib/profile-picture";
import { rateLimit, RATE_RULES } from "@/lib/rate-limit";
import { getImage } from "@/lib/storage";
import { saveProfileImage, UploadError } from "@/lib/uploads";

/** The signed-in user's own picture. Nobody else can load it. */
export async function GET() {
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  const file = await getPictureFile(auth.id);
  const data = file ? await getImage(file) : null;
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(data, {
    headers: {
      "content-type": "image/webp",
      "content-length": String(data.length),
      "cache-control": "private, max-age=3600",
      vary: "Cookie",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}

/** Upload or replace the picture. multipart/form-data with one `image` field. */
export async function PUT(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 256 * 1024) return jsonError(413, "Images must be 5 MB or smaller.");
  const limited = await rateLimit(`picture:user:${auth.id}`, RATE_RULES.picture);
  if (limited) return limited;

  let image: FormDataEntryValue | null;
  try {
    image = (await req.formData()).get("image");
  } catch {
    return jsonError(400, "Send the picture as multipart/form-data.");
  }
  if (!(image instanceof File) || image.size === 0) return jsonError(400, "Choose a picture first.");

  try {
    return NextResponse.json({ picture: await setPicture(auth.id, await saveProfileImage(image)) });
  } catch (err) {
    if (err instanceof UploadError) return jsonError(400, err.message);
    if (err instanceof PicturesUnavailable) return jsonError(503, "Profile pictures are not switched on yet. Please try again later.");
    throw err;
  }
}

export async function DELETE(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireApiUser();
  if (auth instanceof Response) return auth;
  await removePicture(auth.id);
  return NextResponse.json({ ok: true });
}
