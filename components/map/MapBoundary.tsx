"use client";

import { catchError } from "next/error";

/** Keeps a map problem inside the map's own box, so the rest of the page still works. */
function MapFallback() {
  return (
    <div role="status" className="grid h-full w-full place-items-center bg-tint p-4 text-center">
      <div className="space-y-3">
        <p className="text-sm text-ink">The map could not be loaded. Everything else on this page still works.</p>
        {/* A full reload, because a map file that failed to download is not requested again otherwise. */}
        <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">
          Load map again
        </button>
      </div>
    </div>
  );
}

export const MapBoundary = catchError(MapFallback);