"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Select, type SelectOption } from "@/components/ui/Select";
import { LoaderCircle, Search, SlidersHorizontal, X } from "lucide-react";
import { SearchBox } from "@/components/feed/SearchBox";
import { useFeedSearch } from "@/components/feed/useFeedSearch";
import { CONCERN_LEVELS, CONCERN_META } from "@/lib/constants";

interface Option {
  slug: string;
  name: string;
  colour?: string;
}
interface Current {
  q: string;
  category: string;
  area: string;
  concern: string;
  range: string;
  sort: string;
}

/**
 * Filter form. Plain GET form (works without JS); selects auto-submit.
 * Phones and tablets: search pill with a round filter button. Desktop: left rail.
 * All filters live in the URL query string (FR-22).
 */
export function FeedFilters({ categories, areas, current, activeCount }: { categories: Option[]; areas: Option[]; current: Current; activeCount: number }) {
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const { search, searching } = useFeedSearch();
  const submit = () => form.current?.requestSubmit();

  return (
    <form
      ref={form}
      action="/"
      onSubmit={search}
      aria-busy={searching}
      method="get"
      role="search"
      aria-label="Filter awareness posts"
      className="lg:sticky lg:top-24 lg:rounded-3xl lg:bg-surface lg:p-4 lg:shadow-card"
    >
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="f-q" className="label sr-only lg:not-sr-only">
            Keyword
          </label>
          <div className="relative">
            <SearchBox id="f-q" name="q" defaultValue={current.q} placeholder="Search posts" key={current.q} className="input min-h-12 pr-14 pl-4" />
            <button type="submit" aria-label="Search" className="tone-fill absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-md">
              {searching ? <LoaderCircle aria-hidden className="size-[18px] animate-spin" /> : <Search aria-hidden className="size-[18px]" />}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="feed-filters"
          aria-label={activeCount > 0 ? `Filters, ${activeCount} active` : "Filters"}
          className={`relative grid size-12 shrink-0 place-items-center rounded-xl lg:hidden ${open ? "tone-fill" : "bg-surface text-ink ring-1 ring-edge-strong"}`}
        >
          <SlidersHorizontal aria-hidden className="size-[18px]" />
          {activeCount > 0 && (
            <span aria-hidden className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-danger text-xs font-semibold text-white ring-2 ring-white">
              {activeCount}
            </span>
          )}
        </button>
      </div>

      <div id="feed-filters" className={`${open ? "card mt-3 grid grid-cols-1 gap-3 p-3 min-[360px]:grid-cols-2" : "hidden"} lg:mt-3 lg:block lg:space-y-3 lg:rounded-none lg:p-0 lg:shadow-none`}>
        <Field className="min-[360px]:col-span-2" id="f-category" name="category" label="Category" value={current.category} onChange={submit} options={[{ value: "", label: "All categories" }, ...categories.map((c) => ({ value: c.slug, label: c.name, colour: c.colour }))]} />
        <Field id="f-area" name="area" label="Area" value={current.area} onChange={submit} options={[{ value: "", label: "All areas" }, ...areas.map((a) => ({ value: a.slug, label: a.name }))]} />
        <Field
          id="f-concern"
          name="concern"
          label="Concern level"
          value={current.concern.toLowerCase()}
          onChange={submit}
          options={[{ value: "", label: "Any level" }, ...CONCERN_LEVELS.map((l) => ({ value: l.toLowerCase(), label: CONCERN_META[l].label, colour: CONCERN_META[l].colour }))]}
        />
        <Field
          id="f-range"
          name="range"
          label="Published"
          value={current.range}
          onChange={submit}
          options={[
            { value: "all", label: "Any time" },
            { value: "7", label: "Last 7 days" },
            { value: "30", label: "Last 30 days" },
            { value: "90", label: "Last 90 days" },
          ]}
        />
        <Field
          id="f-sort"
          name="sort"
          label="Sort by"
          value={current.sort}
          onChange={submit}
          options={[
            ...(current.q ? [{ value: "relevance", label: "Best match" }] : []),
            { value: "newest", label: "Newest first" },
            { value: "reacted", label: "Most reacted" },
          ]}
        />
        <div className="flex flex-wrap gap-2 pt-1 min-[360px]:col-span-2">
          <button type="submit" className="btn btn-primary flex-1">
            {searching ? "Searching…" : "Apply"}
          </button>
          {activeCount > 0 && (
            <Link href="/" className="btn btn-secondary">
              <X aria-hidden className="size-4" /> Clear
            </Link>
          )}
        </div>
      </div>
    </form>
  );
}

function Field({ label, value, className = "", ...rest }: { className?: string; id: string; name: string; label: string; value: string; onChange: () => void; options: SelectOption[] }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={rest.id} className="label">
        {label}
      </label>
      {/* The key resets the choice when the URL changes, e.g. after Clear. */}
      <Select key={value} defaultValue={value} {...rest} />
    </div>
  );
}
