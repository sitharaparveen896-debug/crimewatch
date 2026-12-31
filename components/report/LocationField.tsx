"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { MapPin, Navigation } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useLocale, useT } from "@/lib/i18n/client";
import { nearestArea, type Pin } from "@/lib/pin";
import type { Place } from "@/lib/queries/places";
import { search } from "@/lib/search";

type Area = Pin & { slug: string; name: string };
export interface ChosenPlace extends Pin {
  name: string;
  area: string;
}
type Item = { kind: "area"; area: Area } | { kind: "place"; place: Place; label: string; area: Area };

const MAX_PLACES = 8;

interface Props {
  id: string;
  label: string;
  areas: Area[];
  /** Slug of the area the report is filed under, "" = none. */
  area: string;
  /** Name of the chosen place, when it was not an area. */
  place: string | null;
  error?: string;
  onArea: (slug: string) => void;
  onPlace: (place: ChosenPlace) => void;
  /** The text was changed, so the earlier choice no longer holds. */
  onClear: () => void;
}

/**
 * Location field: type any area, landmark, road or stop and choose it from the
 * list. A place is filed under the nearest area. Empty, it lists all areas.
 */
export function LocationField({ id, label, areas, area, place, error, onArea, onPlace, onClear }: Props) {
  const t = useT();
  const locale = useLocale();
  /** What is being typed; null shows the choice. */
  const [text, setText] = useState<string | null>(null);
  const [found, setFound] = useState<{ q: string; places: Place[] }>({ q: "", places: [] });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);
  const listId = useId();

  const chosen = areas.find((a) => a.slug === area);
  const shown = text ?? place ?? (chosen ? t(chosen.name) : "");
  const q = (text ?? "").trim();
  const searching = q.length >= 2 && found.q !== q;

  const matching = q ? search(q, areas.map((a) => ({ item: a, fields: [{ text: `${a.name} ${t(a.name)}`, weight: 1 }] }))).hits.map((h) => h.item) : areas;
  const items: Item[] = (q ? matching.slice(0, 3) : matching).map((a) => ({ kind: "area", area: a }));
  if (q.length >= 2) {
    const seen = new Set(items.map((i) => i.area.name.toLowerCase()));
    for (const p of found.places) {
      const near = nearestArea(areas, p);
      const key = `${p.name.toLowerCase()}|${near?.slug}`;
      if (!near || seen.has(key) || seen.has(p.name.toLowerCase())) continue;
      seen.add(key);
      items.push({ kind: "place", place: p, label: locale === "ml" && p.ml ? p.ml : p.name, area: near });
      if (seen.size >= MAX_PLACES + 3) break;
    }
  }

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function typed(value: string) {
    clearTimeout(timer.current);
    const mine = ++latest.current;
    setText(value);
    setActive(0);
    setOpen(true);
    if (area || place) onClear();
    const wanted = value.trim();
    if (wanted.length < 2) return setFound({ q: "", places: [] });
    timer.current = setTimeout(async () => {
      const res = await apiFetch<{ places: Place[] }>(`/api/places?q=${encodeURIComponent(wanted)}`);
      if (mine !== latest.current) return; // a newer word is on its way
      setFound({ q: wanted, places: res.ok ? res.data.places : [] });
    }, 160);
  }

  function show() {
    if (open) return;
    setActive(0);
    setOpen(true);
    // On phones the keyboard covers the lower half, so the list needs the space above it.
    if (window.innerWidth < 640) root.current?.scrollIntoView({ block: "start" });
  }

  function choose(item: Item) {
    clearTimeout(timer.current);
    latest.current++;
    setText(null);
    setOpen(false);
    if (item.kind === "area") onArea(item.area.slug);
    else onPlace({ name: item.label, lat: item.place.lat, lng: item.place.lng, area: item.area.slug });
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      if (items.length) setActive((a) => (e.key === "ArrowDown" ? (a + 1) % items.length : a <= 0 ? items.length - 1 : a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault(); // never sends the report from here
      if (open && items[active] && !searching) choose(items[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault(); // closes the list, not the pop-up
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div
      ref={root}
      className="min-w-0 scroll-mt-20"
      onBlur={(e) => {
        if (root.current?.contains(e.relatedTarget)) return;
        setOpen(false);
        // Typed in full but not tapped in the list: the same choice.
        const name = (i: Item) => (i.kind === "area" ? [i.area.name, t(i.area.name)] : [i.label, i.place.name]);
        const same = q && items.find((i) => name(i).some((n) => n.toLowerCase() === q.toLowerCase()));
        if (same) choose(same);
      }}
    >
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <MapPin aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-brand" />
        <input
          id={id}
          type="text"
          className="input !pl-10"
          placeholder="Type a place or area"
          autoComplete="off"
          maxLength={80}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && items[active] ? `${listId}-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          value={shown}
          onChange={(e) => typed(e.target.value)}
          onFocus={(e) => {
            e.target.select();
            show();
          }}
          onClick={show}
          onKeyDown={onKeyDown}
        />
        {open && (
          <div className="absolute inset-x-0 top-full z-[60] mt-2 rounded-2xl bg-surface p-1.5 shadow-xl ring-1 ring-edge-strong">
            {items.length === 0 && (
              <p role="status" className="px-3 py-2 text-sm text-muted">
                {searching ? "Searching…" : "No place found. Try a nearby landmark, or add a pin on the map."}
              </p>
            )}
            <ul ref={list} id={listId} role="listbox" aria-label="Suggestions" className="max-h-72 overflow-y-auto overscroll-contain">
              {items.map((item, i) => {
                const Icon = item.kind === "area" ? MapPin : Navigation;
                return (
                  <li
                    key={item.kind === "area" ? item.area.slug : `${item.place.name}-${item.place.lat}-${item.place.lng}`}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onPointerMove={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(item)}
                    className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-1.5 text-base leading-snug text-ink ${i === active ? "bg-tint-hover" : ""}`}
                  >
                    <Icon aria-hidden className="size-4 shrink-0 text-brand" />
                    <span className="min-w-0 flex-1">
                      <span data-i18n="exact" className="block font-semibold break-words">
                        {item.kind === "area" ? item.area.name : item.label}
                      </span>
                      {item.kind === "place" && <span className="block text-sm text-muted">{`${item.place.kind} · ${item.area.name}`}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
      {place && chosen && <p className="mt-1 text-sm text-muted">{`Nearest area: ${chosen.name}`}</p>}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
