"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Pause, Play, Radio } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import type { LiveUpdate } from "@/lib/queries/updates";

const REFRESH_MS = 60_000;

/**
 * Moving strip of active alerts and newly reviewed reports. It stops while the
 * pointer or keyboard focus is on it, has its own pause button, and becomes a
 * plain sideways-scrolling list when the device asks for less motion.
 */
export function TickerStrip({ initial }: { initial: LiveUpdate[] }) {
  const [items, setItems] = useState(initial);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const res = await apiFetch<{ items: LiveUpdate[] }>("/api/updates");
      // Same content keeps the same array, so the strip does not re-render for nothing.
      if (res.ok) setItems((old) => (JSON.stringify(old) === JSON.stringify(res.data.items) ? old : res.data.items));
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  // Steady reading speed whatever the amount of text (about 60 px per second).
  const seconds = Math.max(28, Math.round(items.reduce((n, i) => n + i.title.length + i.place.length + 22, 0) * 0.15));

  return (
    <section aria-label="Live updates" className="flex h-12 items-stretch bg-ink text-white" data-paused={paused || undefined}>
      <p className="tone-fill tone-pink flex shrink-0 items-center gap-2 px-2.5 text-sm font-bold sm:px-4">
        <Radio aria-hidden className="size-4" /> Live<span className="hidden sm:inline">updates</span>
      </p>
      {items.length === 0 ? (
        <p className="flex min-w-0 flex-1 items-center px-3 text-sm">
          <span className="truncate">No alerts or new reports right now.</span>
        </p>
      ) : (
        <>
          <div className="ticker min-w-0 flex-1 overflow-hidden">
            <div className="ticker-track flex h-full w-max" style={{ animationDuration: `${seconds}s` }}>
              <Items items={items} />
              <Items items={items} copy />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Start the moving updates" : "Pause the moving updates"}
            className="ticker-toggle grid w-12 shrink-0 place-items-center hover:bg-white/15 focus-visible:-outline-offset-4 focus-visible:outline-white"
          >
            {paused ? <Play aria-hidden className="size-5" /> : <Pause aria-hidden className="size-5" />}
          </button>
        </>
      )}
    </section>
  );
}

/** The list is drawn twice so the loop has no gap; the copy is hidden from keyboards and screen readers. */
function Items({ items, copy = false }: { items: LiveUpdate[]; copy?: boolean }) {
  return (
    <ul aria-hidden={copy || undefined} className={`flex min-w-[100cqw] shrink-0 items-stretch justify-around ${copy ? "ticker-copy" : ""}`}>
      {items.map((i) => (
        <li key={i.kind + i.id} className="flex">
          <Link
            href={i.href}
            prefetch={false}
            tabIndex={copy ? -1 : undefined}
            className="flex items-center gap-2 px-4 text-sm whitespace-nowrap underline-offset-4 hover:underline focus-visible:-outline-offset-4 focus-visible:outline-white"
          >
            <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${i.kind === "alert" ? "bg-[#ffc861] text-ink" : "bg-[#8fe3d3] text-ink"}`}>{i.kind === "alert" ? "Alert" : "Reviewed report"}</span>
            <strong className="font-semibold">{i.place}</strong>
            <span className="inline-block max-w-[28rem] truncate">{i.title}</span>
            <span className="text-[#c5d6e6]">{i.when}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
