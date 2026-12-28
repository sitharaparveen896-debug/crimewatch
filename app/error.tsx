"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw, TriangleAlert } from "lucide-react";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);

  return (
    <div className="mx-auto max-w-lg px-2 py-10">
      <div className="card overflow-hidden text-center">
        <div className="hero-card tone-pink grid place-items-center py-10">
          <TriangleAlert aria-hidden className="size-16 text-white" strokeWidth={1.6} />
        </div>
        <div className="p-6">
          <h1 className="page-title text-ink">This page did not load</h1>
          <p className="mt-2 text-muted">Something went wrong on our side. Try again in a moment. In an emergency, call 112.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button type="button" onClick={() => retry()} className="btn btn-primary">
              <RotateCcw aria-hidden className="size-4" /> Try again
            </button>
            <Link href="/" className="btn btn-secondary">
              Back to the feed
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
