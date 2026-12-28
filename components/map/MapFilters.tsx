"use client";

import { useRef } from "react";
import { Select, type SelectOption } from "@/components/ui/Select";

/** Time period and category for the map. Applies on change; without JavaScript a button submits the form. */
export function MapFilters({ windowDays, category, windows, categories, list }: { windowDays: string; category: string; windows: SelectOption[]; categories: SelectOption[]; list: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const submit = () => form.current?.requestSubmit();
  return (
    <form ref={form} method="get" action="/map" aria-label="Filter the map" className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:max-w-lg">
      <div className="min-w-0">
        <label htmlFor="map-window" className="sr-only">
          Time period
        </label>
        <Select id="map-window" name="window" defaultValue={windowDays} onChange={submit} options={windows} />
      </div>
      <div className="min-w-0">
        <label htmlFor="map-category" className="sr-only">
          Category
        </label>
        <Select id="map-category" name="category" defaultValue={category} onChange={submit} options={categories} />
      </div>
      {list && <input type="hidden" name="view" value="list" />}
      <noscript>
        <button type="submit" className="btn btn-primary">
          Update map
        </button>
      </noscript>
    </form>
  );
}
