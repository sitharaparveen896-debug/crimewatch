import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <span aria-hidden className="tone-fill tone-violet mx-auto grid size-20 place-items-center rounded-3xl">
        <SearchX className="size-10" />
      </span>
      <h1 className="page-title mt-4 text-ink">Page not found</h1>
      <p className="mt-2 text-muted">
        This page does not exist, or the post is not published. Posts appear only after a moderator has reviewed them.
      </p>
      <Link href="/" className="btn btn-primary mt-6">
        Back to the feed
      </Link>
    </div>
  );
}
