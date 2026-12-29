"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type InputHTMLAttributes, type Ref } from "react";
import { useRouter } from "next/navigation";
import { FileText, MapPin, Tag } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import type { Suggestions } from "@/lib/queries/feed";

const ICON = { post: FileText, area: MapPin, category: Tag } as const;

/** Search field that suggests areas, topics and posts while typing. Enter still opens the full results. */
export function SearchBox({ inputRef, onLeave, ...input }: InputHTMLAttributes<HTMLInputElement> & { id: string; inputRef?: Ref<HTMLInputElement>; onLeave?: () => void }) {
  const [found, setFound] = useState<Suggestions | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);
  const router = useRouter();
  const listId = useId();
  const items = open && found ? found.items : [];

  useEffect(() => () => clearTimeout(timer.current), []);

  function typed(q: string) {
    clearTimeout(timer.current);
    const mine = ++latest.current;
    setActive(-1);
    if (q.trim().length < 2) return setOpen(false);
    timer.current = setTimeout(async () => {
      const res = await apiFetch<Suggestions>(`/api/search?q=${encodeURIComponent(q.trim())}`);
      if (!res.ok || mine !== latest.current) return; // a newer word is on its way
      setFound(res.data);
      setOpen(true);
    }, 160);
  }

  function close() {
    clearTimeout(timer.current);
    latest.current++;
    setOpen(false);
    setActive(-1);
  }

  function go(href: string) {
    close();
    router.push(href);
    onLeave?.();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!items.length) return;
      e.preventDefault();
      setActive((a) => (e.key === "ArrowDown" ? (a + 1) % items.length : a <= 0 ? items.length - 1 : a - 1));
    } else if (e.key === "Enter") {
      if (items[active]) {
        e.preventDefault();
        go(items[active].href);
      } else close();
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      close();
    } else input.onKeyDown?.(e);
  }

  return (
    <div
      ref={root}
      className="relative min-w-0 flex-1"
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget)) close();
      }}
    >
      <input
        {...input}
        ref={inputRef}
        type="search"
        autoComplete="off"
        role="combobox"
        aria-expanded={items.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => typed(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {open && found && (
        <div className="absolute inset-x-0 top-full z-[1060] mt-1.5 min-w-64 rounded-2xl bg-surface p-1.5 text-left shadow-xl ring-1 ring-edge-strong">
          {found.corrected && (
            <p className="px-3 py-1.5 text-sm text-muted">
              Showing results for <strong data-i18n="raw" className="text-ink">{found.corrected}</strong>
            </p>
          )}
          {items.length === 0 && <p className="px-3 py-2 text-sm text-muted">No matches yet. Try another word.</p>}
          <ul id={listId} role="listbox" aria-label="Suggestions" className="max-h-80 overflow-y-auto">
            {items.map((s, i) => {
              const Icon = ICON[s.kind];
              return (
                <li
                  key={s.href}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onPointerMove={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(s.href)}
                  className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-1.5 text-base leading-snug text-ink ${i === active ? "bg-tint-hover" : ""}`}
                >
                  <Icon aria-hidden className="size-4 shrink-0 text-brand" />
                  <span className="min-w-0 flex-1">
                    <span data-i18n="exact" className="line-clamp-2 font-semibold">
                      {s.title}
                    </span>
                    <span className="block text-sm text-muted">{s.note}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}