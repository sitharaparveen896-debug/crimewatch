import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { PageHero } from "@/components/layout/PageHero";
import { TrackForm } from "@/components/report/TrackForm";

export const metadata: Metadata = {
  title: "Track a report",
  description: "Check the review status of a report with its tracking code. No account needed.",
};

export default function TrackPage() {
  return (
    <div className="mx-auto max-w-2xl px-3 py-4 sm:px-4 sm:py-6">
      <PageHero title="Track a report" tone="violet">
        Enter the code you received after submitting. You will see the review status. Internal moderator and police notes are never shown here.
      </PageHero>
      <div className="card p-4 sm:p-6">
        <Suspense fallback={<div aria-hidden className="h-20 animate-pulse rounded-xl bg-tint" />}>
          <TrackForm />
        </Suspense>
      </div>
      <p className="mt-4 text-sm text-muted">
        Logged in when you reported?{" "}
        <Link href="/profile" className="font-semibold text-brand underline">
          Your profile
        </Link>{" "}
        lists all your reports.{" "}
        <Link href="/report" className="font-semibold text-brand underline">
          Report a new concern
        </Link>
      </p>
    </div>
  );
}
