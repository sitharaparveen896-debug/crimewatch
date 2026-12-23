"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { CONCERN_LEVELS, CONCERN_META } from "@/lib/constants";

interface Option {
  slug: string;
  name: string;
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
  const submit = () => form.current?.requestSubmit();

  return (
    <form
      ref={form}
      action="/"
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
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-faint" />
            <input id="f-q" name="q" type="search" defaultValue={current.q} placeholder="Search posts, e.g. OTP, bus stop" className="input rounded-full border-transparent pl-10 shadow-card lg:border-edge-strong lg:shadow-none" />
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="feed-filters"
          aria-label={activeCount > 0 ? `Filters, ${activeCount} active` : "Filters"}
          className={`relative grid size-11 shrink-0 place-items-center rounded-full shadow-card lg:hidden ${open ? "bg-brand text-white" : "bg-surface text-ink"}`}
        >
          <SlidersHorizontal aria-hidden className="size-[18px]" />
          {activeCount > 0 && (
            <span aria-hidden className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-brand text-[10px] font-semibold text-white ring-2 ring-white">
              {activeCount}
            </span>
          )}
        </button>
      </div>

      <div id="feed-filters" className={`${open ? "card mt-3 grid grid-cols-2 gap-3 p-4" : "hidden"} lg:mt-3 lg:block lg:space-y-3 lg:rounded-none lg:p-0 lg:shadow-none`}>
        <Select id="f-category" name="category" label="Category" value={current.category} onChange={submit}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select id="f-area" name="area" label="Area" value={current.area} onChange={submit}>
          <option value="">All areas</option>
          {areas.map((a) => (
            <option key={a.slug} value={a.slug}>
              {a.name}
            </option>
          ))}
        </Select>
        <Select id="f-concern" name="concern" label="Area concern level" value={current.concern.toLowerCase()} onChange={submit}>
          <option value="">Any level</option>
          {CONCERN_LEVELS.map((l) => (
            <option key={l} value={l.toLowerCase()}>
              {CONCERN_META[l].label}
            </option>
          ))}
        </Select>
        <Select id="f-range" name="range" label="Published" value={current.range} onChange={submit}>
          <option value="all">Any time</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
        </Select>
        <Select id="f-sort" name="sort" label="Sort by" value={current.sort} onChange={submit}>
          <option value="newest">Newest first</option>
          <option value="reacted">Most reacted</option>
        </Select>
        <div className="col-span-2 flex gap-2 pt-1">
          <button type="submit" className="btn btn-primary flex-1">
            Apply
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

function Select({
  id,
  name,
  label,
  value,
  onChange,
  children,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select id={id} name={name} defaultValue={value} onChange={onChange} className="input">
        {children}
      </select>
    </div>
  );
}
