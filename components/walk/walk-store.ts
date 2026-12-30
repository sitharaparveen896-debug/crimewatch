import { useEffect, useState, useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/api-client";
import { viewOf, type Share, type Walk, type WalkView } from "@/lib/walk";
import { newWalkKey, seal, walkLink } from "@/lib/walk-crypto";

/**
 * The walk of this phone. Kept in localStorage, so it goes on after a reload or
 * when the app is opened again. `signal` is about right now and is not kept.
 */
const KEY = "cw-walk";
/** One name per open tab; the tab named in the walk is the one that follows the phone. */
export const TAB = typeof window === "undefined" ? "" : Math.random().toString(36).slice(2);

export interface Signal {
  location: "ok" | "denied" | "lost";
  /** The newest state did not reach the followers. */
  unsent: boolean;
}
const GOOD: Signal = { location: "ok", unsent: false };

let walk: Walk | null = null;
let signal = GOOD;
let loaded = false;
const listeners = new Set<() => void>();
const tellAll = () => listeners.forEach((l) => l());

function parse(raw: string | null): Walk | null {
  try {
    const w = JSON.parse(raw ?? "null") as Walk | null;
    return w && typeof w.to === "string" && typeof w.eta === "number" && Array.isArray(w.route?.points) && Array.isArray(w.trail) ? w : null;
  } catch {
    return null;
  }
}

export function getWalk(): Walk | null {
  if (!loaded && typeof window !== "undefined") {
    loaded = true;
    try {
      walk = parse(localStorage.getItem(KEY));
    } catch {
      /* storage blocked: the walk lasts until the page is closed */
    }
    window.addEventListener("storage", (e) => {
      if (e.key !== KEY) return;
      walk = parse(e.newValue);
      tellAll();
    });
  }
  return walk;
}

export function setWalk(next: Walk | null) {
  if (next === getWalk()) return;
  walk = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    /* as above */
  }
  tellAll();
}
export function changeWalk(change: (w: Walk) => Walk) {
  const w = getWalk();
  if (w) setWalk(change(w));
}

export function setSignal(part: Partial<Signal>) {
  const next = { ...signal, ...part };
  if (next.location === signal.location && next.unsent === signal.unsent) return;
  signal = next;
  tellAll();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useWalk = () => useSyncExternalStore(subscribe, getWalk, () => null);
export const useSignal = () => useSyncExternalStore(subscribe, () => signal, () => GOOD);

/** The current time, renewed every second. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/* ---- Sharing ---- */

/** Link for followers, or null when the walk is not shared. */
export function liveLink(w: Walk | null = getWalk()): string | null {
  return w?.share && !w.ended ? walkLink(window.location.origin, w.share) : null;
}

/** Null when it could not be shared, with the reason. */
export async function createShare(w: Walk): Promise<{ share: Share } | { error: string }> {
  try {
    const key = newWalkKey();
    const res = await apiFetch<{ id: string; token: string }>("/api/walk", { method: "POST", json: { data: await seal(key, viewOf(w, Date.now())) } });
    return res.ok ? { share: { ...res.data, key } } : { error: res.error.error };
  } catch {
    return { error: "This browser cannot share the walk securely." };
  }
}

/** "gone" when the server no longer has the walk, for example after 12 hours. */
export async function sendView(share: Share, view: WalkView, ended: boolean): Promise<"ok" | "gone" | "failed"> {
  const res = await apiFetch(`/api/walk/${share.id}`, { method: "PUT", json: { token: share.token, data: await seal(share.key, view), ended }, keepalive: ended });
  return res.ok ? "ok" : res.error.status === 404 ? "gone" : "failed";
}
