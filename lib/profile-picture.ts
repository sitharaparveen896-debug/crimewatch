import "server-only";
import { cache } from "react";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { removeImage } from "@/lib/storage";

/**
 * Profile pictures are private: they are served only to their owner through
 * /api/me/picture and never appear next to the public alias, because a photo
 * would undo the anonymity of the account.
 */

/** The table comes from a later migration, so the site must also run without it. */
const tableMissing = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2021";

export class PicturesUnavailable extends Error {}

export const getPictureFile = cache(async (userId: string): Promise<string | null> => {
  try {
    return (await db.profilePicture.findUnique({ where: { userId }, select: { file: true } }))?.file ?? null;
  } catch (err) {
    if (tableMissing(err)) return null;
    throw err;
  }
});

const pictureUrl = (file: string) => `/api/me/picture?v=${file.slice("profile-".length, "profile-".length + 10)}`;

/** Address of the user's own picture. The version changes with every upload, so browsers never show an old one. */
export async function getPictureUrl(userId: string): Promise<string | null> {
  const file = await getPictureFile(userId);
  return file ? pictureUrl(file) : null;
}

/** Points the account at a stored file and deletes the previous one. Returns the new address. */
export async function setPicture(userId: string, file: string): Promise<string> {
  try {
    const old = await db.profilePicture.findUnique({ where: { userId }, select: { file: true } });
    await db.profilePicture.upsert({ where: { userId }, create: { userId, file }, update: { file } });
    if (old) await removeImage(old.file);
    return pictureUrl(file);
  } catch (err) {
    await removeImage(file);
    if (tableMissing(err)) throw new PicturesUnavailable();
    throw err;
  }
}

export async function removePicture(userId: string): Promise<void> {
  try {
    const old = await db.profilePicture.findUnique({ where: { userId }, select: { file: true } });
    if (!old) return;
    await db.profilePicture.deleteMany({ where: { userId } });
    await removeImage(old.file);
  } catch (err) {
    if (!tableMissing(err)) throw err;
  }
}
