import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { PageHero } from "@/components/layout/PageHero";
import { ReportFormLoader, ReportFormSkeleton } from "@/components/report/ReportFormLoader";

export const metadata: Metadata = {
  title: "Report a concern",
  description: "Share a community safety concern anonymously. Every report is reviewed by a moderator before anything is published.",
};

/** Full page for direct visits. Links inside the site open the same form as a pop-up (app/@modal). */
export default function ReportPage() {
  return (
    <div className="w-full px-2 py-4 sm:px-3 sm:py-6">
      <PageHero title="Report a concern" tone="pink">
        No name or account needed. A moderator checks every report before anything is published.
      </PageHero>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="card p-3 sm:p-5">
          <Suspense fallback={<ReportFormSkeleton />}>
            <ReportFormLoader />
          </Suspense>
        </div>
        <aside aria-labelledby="next-h" className="card p-3 sm:p-5">
          <h2 id="next-h" className="card-title text-ink">
            What happens next
          </h2>
          <ol className="mt-3 list-decimal space-y-3 pl-5 text-muted marker:font-bold marker:text-[#cf1f6f]">
            <li>You get a tracking code. Save it, because it is the only way to check an anonymous report.</li>
            <li>A moderator reads your report and removes anything that could identify a person.</li>
            <li>They publish it, ask you for changes, or decline it with a reason.</li>
          </ol>
          <Link href="/track" className="btn btn-secondary mt-4 w-full">
            Track a report
          </Link>
        </aside>
      </div>
    </div>
  );
}
