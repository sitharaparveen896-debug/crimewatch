import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFilterOptions } from "@/lib/queries/feed";
import { ReportForm } from "@/components/report/ReportForm";

/** Loads the choices for the report form. Used by the pop-up and by the /report page. */
export async function ReportFormLoader() {
  const [user, { categories }, areas] = await Promise.all([
    getCurrentUser(),
    getFilterOptions(),
    db.area.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { slug: true, name: true, latitude: true, longitude: true } }),
  ]);
  return <ReportForm categories={categories} areas={areas.map((a) => ({ slug: a.slug, name: a.name, lat: a.latitude, lng: a.longitude }))} user={user ? { alias: user.alias } : null} />;
}

export function ReportFormSkeleton() {
  return (
    <div aria-hidden className="space-y-5">
      <div className="h-20 animate-pulse rounded-2xl bg-tint" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-2">
          <div className="h-4 w-32 animate-pulse rounded bg-tint" />
          <div className="h-11 animate-pulse rounded-xl bg-tint" />
        </div>
      ))}
      <div className="h-36 animate-pulse rounded-xl bg-tint" />
    </div>
  );
}
