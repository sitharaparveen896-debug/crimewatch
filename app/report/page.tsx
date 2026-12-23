import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getFilterOptions } from "@/lib/queries/feed";
import { PageHero } from "@/components/layout/PageHero";
import { ReportForm } from "@/components/report/ReportForm";

export const metadata: Metadata = {
  title: "Report a concern",
  description: "Share a community safety concern anonymously. Every report is reviewed by a moderator before anything is published.",
};

async function ReportFormLoader() {
  const [user, { categories, areas }] = await Promise.all([getCurrentUser(), getFilterOptions()]);
  return <ReportForm categories={categories} areas={areas} user={user ? { alias: user.alias } : null} />;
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
      <PageHero title="Report a concern">
        No name, email or phone number needed. A moderator reviews every report, removes identifying details and decides whether to publish an awareness post.
      </PageHero>
      <div className="card p-4 sm:p-6">
        <Suspense fallback={<FormSkeleton />}>
          <ReportFormLoader />
        </Suspense>
      </div>
    </div>
  );
}
