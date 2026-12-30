"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MapPinned, X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useLocale } from "@/lib/i18n/client";
import { distanceKm, type Pin } from "@/lib/pin";
import type { NearbyArea } from "@/lib/queries/nearby";
import { readLaunch, useAppState } from "@/components/nearby/app-state";
import { playChime } from "@/components/nearby/chime";

const LIST_MS = 5 * 60_000;
const TOLD_KEY = "cw-near-told";

/** The closest area whose circle holds this spot, when there is something to tell about it. */
function areaAt(areas: NearbyArea[], here: Pin): NearbyArea | null {
  let best: NearbyArea | null = null;
  let bestKm = Infinity;
  for (const a of areas) {
    const km = distanceKm(a, here);
    if (a.worth && km * 1000 <= a.radius && km < bestKm) {
      best = a;
      bestKm = km;
    }
  }
  return best;
}

/** Each area once per visit, and again when a new alert starts there. */
function firstTime(a: NearbyArea): boolean {
  try {
    const told = JSON.parse(sessionStorage.getItem(TOLD_KEY) ?? "{}") as Record<string, string>;
    if (told[a.slug] === a.mark) return false;
    sessionStorage.setItem(TOLD_KEY, JSON.stringify({ ...told, [a.slug]: a.mark }));
  } catch {
    /* storage blocked */
  }
  return true;
}

/**
 * While the Android app is open and nearby alerts are on, shows a card with a
 * sound when the phone comes near an area. (When it is closed, the app itself
 * sends a notification.) The location is only compared here, on the phone.
 */
export function NearbyWatcher() {
  const app = useAppState();
  const locale = useLocale();
  const [near, setNear] = useState<NearbyArea | null>(null);
  const list = useRef<{ areas: NearbyArea[]; lang: string; at: number } | null>(null);

  useEffect(readLaunch, []);

  useEffect(() => {
    if (app !== "on" || !("geolocation" in navigator)) return;
    let watch: number | null = null;
    let here = true;
    let busy = false;

    async function check(at: Pin) {
      if (busy) return;
      busy = true;
      try {
        const now = Date.now();
        if (!list.current || list.current.lang !== locale || now - list.current.at > LIST_MS) {
          const res = await apiFetch<{ areas: NearbyArea[] }>(`/api/nearby?lang=${locale}`);
          if (res.ok) list.current = { areas: res.data.areas, lang: locale, at: now };
        }
        const area = here && list.current ? areaAt(list.current.areas, at) : null;
        if (!area || !firstTime(area)) return;
        setNear(area);
        playChime();
        navigator.vibrate?.([80, 60, 80]);
      } finally {
        busy = false;
      }
    }
    // Only while the app is on the screen.
    function follow() {
      const visible = document.visibilityState === "visible";
      if (visible && watch === null) {
        watch = navigator.geolocation.watchPosition((p) => void check({ lat: p.coords.latitude, lng: p.coords.longitude }), () => {}, { maximumAge: 60_000 });
      } else if (!visible && watch !== null) {
        navigator.geolocation.clearWatch(watch);
        watch = null;
      }
    }
    follow();
    document.addEventListener("visibilitychange", follow);
    return () => {
      here = false;
      document.removeEventListener("visibilitychange", follow);
      if (watch !== null) navigator.geolocation.clearWatch(watch);
    };
  }, [app, locale]);

  if (!near) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-[1090] flex justify-center px-2">
      <section role="alert" className="pointer-events-auto w-full max-w-md rounded-2xl bg-surface p-3 shadow-xl ring-2 ring-brand">
        <div className="flex items-start gap-3">
          <span className="tone-fill tone-blue grid size-10 shrink-0 place-items-center rounded-xl">
            <MapPinned aria-hidden className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p data-i18n="raw" className="font-display text-lg leading-tight font-bold text-ink">{near.title}</p>
            <p data-i18n="raw" className="mt-1 text-base leading-snug break-words whitespace-pre-line text-ink">{near.text}</p>
          </div>
          <button type="button" onClick={() => setNear(null)} aria-label="Dismiss notification" className="grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-tint">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <Link href={`/areas/${near.slug}`} onClick={() => setNear(null)} className="btn btn-primary mt-3 w-full">
          See posts and safety advice
        </Link>
      </section>
    </div>
  );
}
