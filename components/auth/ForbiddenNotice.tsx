import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export function ForbiddenNotice() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <span aria-hidden className="mx-auto grid size-20 place-items-center rounded-3xl bg-danger text-white">
        <ShieldAlert className="size-10" />
      </span>
      <h1 className="page-title mt-4 text-ink">403 — Access denied</h1>
      <p className="mt-2 text-muted">
        Your account does not have permission to view this page. Admin and police areas are restricted to authorised
        personnel.
      </p>
      <Link href="/" className="btn btn-primary mt-6">
        Back to the feed
      </Link>
    </div>
  );
}
