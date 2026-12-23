import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";

/** Safety-tips library grouped by active category, plus general tips (FR-30). */
export async function getTipsLibrary() {
  await io(); // admin-editable: read per request, never baked in at build time
  const [categories, general] = await Promise.all([
    db.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: {
        slug: true,
        name: true,
        icon: true,
        colour: true,
        safetyTip: true,
        tips: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, body: true } },
      },
    }),
    db.safetyTip.findMany({ where: { categoryId: null }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, body: true } }),
  ]);
  return { categories, general };
}
export type TipsLibrary = Awaited<ReturnType<typeof getTipsLibrary>>;
