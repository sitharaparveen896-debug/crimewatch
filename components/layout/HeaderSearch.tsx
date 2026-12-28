"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

/**
 * Keyword search that submits to the feed (/?q=…). On phones it collapses
 * to an icon that expands a full-width search row under the top bar.
 */
export function HeaderSearch() {
  const [open, setOpen] = useState(false);
  const mobileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) mobileInput.current?.focus();
  }, [open]);

  return (
    <>
      <form action="/" role="search" className="hidden max-w-xs min-w-40 flex-1 xl:block">
        <label htmlFor="header-search" className="sr-only">
          Search awareness posts
        </label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-brand" />
          <input
            id="header-search"
            name="q"
            type="search"
            placeholder="Search posts"
            className="block min-h-11 w-full rounded-full border-2 border-brand/25 bg-surface py-2 pr-3 pl-10 text-base text-ink placeholder:text-faint focus:border-brand focus:ring-2 focus:ring-brand/30 focus:outline-none"
          />
        </div>
      </form>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-search"
        className="hidden size-11 place-items-center rounded-full text-ink hover:bg-tint min-[440px]:grid xl:hidden"
        aria-label={open ? "Close search" : "Open search"}
      >
        {open ? <X aria-hidden className="size-5" /> : <Search aria-hidden className="size-5" />}
      </button>

      {open && (
        <form
          id="mobile-search"
          action="/"
          role="search"
          onSubmit={() => setOpen(false)}
          className="absolute inset-x-0 top-full flex gap-2 border-y border-edge bg-surface px-3 py-3 shadow-card xl:hidden"
        >
          <label htmlFor="mobile-search-input" className="sr-only">
            Search awareness posts
          </label>
          <input
            ref={mobileInput}
            id="mobile-search-input"
            name="q"
            type="search"
            placeholder="Search posts"
            onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
            className="input min-w-0 flex-1 rounded-full"
          />
          <button type="submit" className="btn btn-primary rounded-full">
            Search
          </button>
        </form>
      )}
    </>
  );
}
