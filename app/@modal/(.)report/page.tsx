import { Suspense } from "react";
import { ReportDialog } from "@/components/report/ReportDialog";
import { ReportFormLoader, ReportFormSkeleton } from "@/components/report/ReportFormLoader";

/** Links to /report open the form over the current page. A direct visit or a refresh shows app/report/page.tsx. */
export default function ReportModal() {
  return (
    <ReportDialog>
      <Suspense fallback={<ReportFormSkeleton />}>
        <ReportFormLoader />
      </Suspense>
    </ReportDialog>
  );
}
