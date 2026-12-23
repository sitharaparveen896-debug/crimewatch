import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export function ForbiddenNotice() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <ShieldAlert aria-hidden className="mx-auto size-12 text-danger" />
      <h1 className="mt-4 text-2xl font-bold text-ink">403 — Access denied</h1>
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
