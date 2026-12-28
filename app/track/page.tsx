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
    <div className="w-full px-2 py-4 sm:px-3 sm:py-6">
      <PageHero title="Track a report" tone="violet">
        Enter the code you received after submitting. You will see the review status. Internal moderator and police notes are never shown here.
      </PageHero>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_28rem]">
      <div className="card p-3 sm:p-5">
        <Suspense fallback={<div aria-hidden className="h-20 animate-pulse rounded-xl bg-tint" />}>
          <TrackForm />
        </Suspense>
      </div>
        <aside aria-labelledby="help-h" className="card p-3 sm:p-5">
          <h2 id="help-h" className="card-title text-ink">
            Cannot find your code?
          </h2>
          <p className="mt-2 text-muted">
            It was shown once, right after you sent the report. If you were logged in, <Link href="/profile" className="link">your account</Link> lists every report with its code.
          </p>
          <p className="mt-3 text-muted">An anonymous report cannot be found without the code. You are welcome to send it again.</p>
          <Link href="/report" className="btn btn-report mt-4 w-full">
            Report a concern
          </Link>
        </aside>
      </div>
    </div>
  );
}
