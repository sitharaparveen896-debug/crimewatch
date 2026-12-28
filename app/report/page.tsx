import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFilterOptions } from "@/lib/queries/feed";
import { PageHero } from "@/components/layout/PageHero";
import { ReportForm } from "@/components/report/ReportForm";

export const metadata: Metadata = {
  title: "Report a concern",
  description: "Share a community safety concern anonymously. Every report is reviewed by a moderator before anything is published.",
};

async function ReportFormLoader() {
  const [user, { categories }, areas] = await Promise.all([
    getCurrentUser(),
    getFilterOptions(),
    db.area.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { slug: true, name: true, latitude: true, longitude: true } }),
  ]);
  return <ReportForm categories={categories} areas={areas.map((a) => ({ slug: a.slug, name: a.name, lat: a.latitude, lng: a.longitude }))} user={user ? { alias: user.alias } : null} />;
}

function FormSkeleton() {
  return (
    <div aria-hidden className="space-y-5">
      <div className="h-36 animate-pulse rounded-2xl bg-tint" />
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

export default function ReportPage() {
  return (
    <div className="mx-auto max-w-2xl px-3 py-4 sm:px-4 sm:py-6">
      <PageHero title="Report a concern" tone="pink">
        No name or account needed. A moderator checks every report before anything is published.
      </PageHero>
      <div className="card p-4 sm:p-6">
        <Suspense fallback={<FormSkeleton />}>
          <ReportFormLoader />
        </Suspense>
      </div>
    </div>
  );
}
