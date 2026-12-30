"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ShieldAlert, X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { CONCERN_META, type ConcernLevel } from "@/lib/constants";
import { useLocale, useT } from "@/lib/i18n/client";
import { distanceKm, type Pin } from "@/lib/pin";
import type { NearbyArea } from "@/lib/queries/nearby";
import { appShowsLevels, readLaunch, useAppState } from "@/components/nearby/app-state";
import { playChime } from "@/components/nearby/chime";

const LIST_MS = 5 * 60_000;
const TOLD_KEY = "cw-near-told";
const BUZZ: Record<ConcernLevel, number[]> = { LOW: [80], MODERATE: [80, 60, 80], HIGH: [160, 80, 160, 80, 160], CRITICAL: [300, 100, 300, 100, 300, 100, 300] };

/** Also puts it in the phone's notification bar. True when the app does that, with the sound of the level. */
async function showInBar(a: NearbyArea): Promise<boolean> {
  try {
    if (!appShowsLevels() || Notification.permission !== "granted") return false;
    await navigator.serviceWorker.register("/sw.js");
    // A worker that does not start must not leave the person without any sound.
    const worker = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(r, 3000, null))]);
    if (!worker) return false;
    await worker.showNotification(a.title, { body: a.text, tag: `near-${a.slug}`, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", data: { url: `/areas/${a.slug}` } });
    return true;
  } catch {
    return false;
  }
}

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
  const t = useT();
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
        if (await showInBar(area)) return;
        playChime(area.level);
        navigator.vibrate?.(BUZZ[area.level]);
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
  const { colour, label } = CONCERN_META[near.level];
  const levelLine = t(`Concern level: ${label}`); // the band already says it
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-[1090] flex justify-center px-2">
      <section role="alert" data-level={near.level} className="pointer-events-auto w-full max-w-md overflow-hidden rounded-2xl bg-surface shadow-xl ring-4" style={{ "--tw-ring-color": colour } as React.CSSProperties}>
        <div className="flex items-center gap-3 p-3 text-[#06141d]" style={{ backgroundColor: colour }}>
          <ShieldAlert aria-hidden className="size-8 shrink-0" strokeWidth={2.25} />
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl leading-tight font-extrabold">{label} concern</p>
            <p data-i18n="raw" className="text-base leading-snug font-semibold">{near.title}</p>
          </div>
          <button type="button" onClick={() => setNear(null)} aria-label="Dismiss notification" className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/70 hover:bg-white">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="p-3">
          <p data-i18n="raw" className="text-base leading-snug break-words whitespace-pre-line text-ink">{near.text.split("\n").filter((l) => l !== levelLine).join("\n")}</p>
          <Link href={`/areas/${near.slug}`} onClick={() => setNear(null)} className="btn btn-primary mt-3 w-full">
            See posts and safety advice
          </Link>
        </div>
      </section>
    </div>
  );
}
