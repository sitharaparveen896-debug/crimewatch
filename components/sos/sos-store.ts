import { useSyncExternalStore } from "react";
import { sosUsed } from "@/components/sos/open";
import { changeWalk, getWalk } from "@/components/walk/walk-store";
import { apiFetch } from "@/lib/api-client";
import type { SosStatus } from "@/lib/sos-alert";
import { applyAnswer } from "@/lib/walk";

/**
 * The SOS of this phone. Pressing SOS counts down 3 seconds (the only guard against a
 * press by mistake), then sends the alert with whatever is known. The location is
 * looked for meanwhile and sent on until the person is safe or staff close the alert,
 * also after the SOS screen was closed or the page was loaded again.
 */
export interface Spot {
  lat: number;
  lng: number;
  acc: number;
  time: number;
}
export type Where = { state: "searching" } | { state: "found"; spot: Spot } | { state: "failed"; why: string };
export interface Sos {
  phase: "idle" | "count" | "sending" | "sent" | "refused" | "over" | "safe";
  left: number;
  where: Where;
  status: SosStatus;
  signedIn: boolean;
  /** Why it was refused, or that there is no connection. */
  problem: string | null;
}

const KEY = "cw-sos-alert";
const COUNT = 3;
const SEND_MS = 10_000;
const RETRY_MS = 3_000;
const LONGEST_MS = 6 * 3_600_000;
const IDLE: Sos = { phase: "idle", left: COUNT, where: { state: "searching" }, status: "OPEN", signedIn: true, problem: null };

interface Saved {
  id: string;
  token: string;
  at: number;
  signedIn: boolean;
}

let sos = IDLE;
let saved: Saved | null = null;
let watch: number | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
/** A newer press or a cancel makes older answers count for nothing. */
let turn = 0;
const listeners = new Set<() => void>();

function set(part: Partial<Sos>) {
  sos = { ...sos, ...part };
  listeners.forEach((l) => l());
}

function remember(next: Saved | null) {
  saved = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: it lasts until the page is closed */
  }
}
function recall(): Saved | null {
  if (saved) return saved;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    if (s && typeof s.id === "string" && typeof s.token === "string" && Date.now() - s.at < LONGEST_MS) saved = s;
  } catch {
    /* as above */
  }
  return saved;
}

const spot = () => (sos.where.state === "found" ? { lat: sos.where.spot.lat, lng: sos.where.spot.lng, acc: sos.where.spot.acc } : undefined);

export function locate() {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
  if (!("geolocation" in navigator)) return set({ where: { state: "failed", why: "This browser cannot share a location." } });
  if (sos.where.state !== "found") set({ where: { state: "searching" } });
  watch = navigator.geolocation.watchPosition(
    (p) => {
      const first = sos.where.state !== "found";
      set({ where: { state: "found", spot: { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.max(1, Math.round(p.coords.accuracy)), time: Date.now() } } });
      if (first && sos.phase === "sent") void tell(); // the first location is not kept waiting
    },
    (e) => {
      if (sos.where.state === "found" && e.code !== e.PERMISSION_DENIED) return;
      set({ where: { state: "failed", why: e.code === e.PERMISSION_DENIED ? "Your location is off for this site. Allow it in the browser or phone settings, then try again." : "Your location could not be found. Turn on Location in your phone, or move near a window, and try again." } });
    },
    { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
  );
}

function halt() {
  turn++;
  clearTimeout(timer);
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
}

/** Sends the newest location and learns whether somebody is responding. */
async function tell(again = false) {
  clearTimeout(timer);
  const mine = turn;
  const to = recall();
  if (!to) return;
  const res = await apiFetch<{ status: SosStatus }>(`/api/sos/${to.id}`, { method: "PUT", json: { token: to.token, spot: spot(), again } });
  if (mine !== turn) return;
  if (res.ok) set({ phase: "sent", status: res.data.status, problem: null });
  else if (res.error.status === 404) {
    remember(null);
    if (again) return void create(); // the earlier one is over: this press is a new one
    halt();
    return set({ phase: "over" });
  } else set({ problem: "No connection. Trying again…" });
  clearTimeout(timer);
  timer = setTimeout(() => void tell(again && !res.ok), res.ok ? SEND_MS : RETRY_MS);
}

async function create() {
  clearTimeout(timer);
  const mine = turn;
  set({ phase: "sending" });
  const sentSpot = spot();
  const res = await apiFetch<{ id: string; token: string; signedIn: boolean }>("/api/sos", { method: "POST", json: { spot: sentSpot } });
  if (mine !== turn) {
    // Cancelled while it was on its way.
    if (res.ok) void apiFetch(`/api/sos/${res.data.id}`, { method: "PUT", json: { token: res.data.token, cancel: true } });
    return;
  }
  if (res.ok) {
    remember({ ...res.data, at: Date.now() });
    set({ phase: "sent", status: "OPEN", signedIn: res.data.signedIn, problem: null });
    navigator.vibrate?.([200, 100, 200]);
    sosUsed();
    timer = setTimeout(() => void tell(), sentSpot || !spot() ? SEND_MS : 0);
  } else if (res.error.status >= 400 && res.error.status < 500) {
    set({ phase: "refused", problem: res.error.error });
  } else {
    set({ problem: "No connection. Trying again…" });
    timer = setTimeout(() => void create(), RETRY_MS);
  }
}

/** SOS was pressed. */
export function pressSos() {
  if (sos.phase === "count" || sos.phase === "sending") return;
  if (sos.phase === "sent") return void tell(true);
  halt();
  const old = recall();
  const pos = getWalk()?.ended ? null : (getWalk()?.pos ?? null);
  // During a walk the location is known already.
  const known: Where = pos && Date.now() - pos.time < 3 * 60_000 ? { state: "found", spot: { lat: pos.lat, lng: pos.lng, acc: pos.acc, time: pos.time } } : { state: "searching" };
  set({ ...IDLE, where: known, ...(old && { phase: "sent" as const, signedIn: old.signedIn }) });
  locate();
  if (old) return void tell(true);
  set({ phase: "count" });
  const step = () => {
    if (sos.left <= 1) return void create();
    set({ left: sos.left - 1 });
    timer = setTimeout(step, 1000);
  };
  timer = setTimeout(step, 1000);
}

export function sendNow() {
  if (sos.phase !== "count" && sos.phase !== "refused") return;
  void create();
}

/** Before it is sent: nothing happens. */
export function dropSos() {
  if (sos.phase === "sent") return;
  halt();
  set(IDLE);
}

/** "I am safe". False without a connection; then the alert goes on. */
export async function endSos(): Promise<boolean> {
  const to = recall();
  if (to) {
    const res = await apiFetch(`/api/sos/${to.id}`, { method: "PUT", json: { token: to.token, cancel: true } });
    if (!res.ok && res.error.status !== 404) return false;
  }
  const running = sos.phase !== "idle";
  halt();
  remember(null);
  if (running) set({ phase: "safe" });
  changeWalk((w) => (w.sos ? applyAnswer(w, "safe", Date.now()) : w));
  return true;
}

/** After a reload: goes on sending the location of an alert that is still open. */
export function resumeSos() {
  const old = sos.phase === "idle" ? recall() : null;
  if (!old) return;
  set({ ...IDLE, phase: "sent", signedIn: old.signedIn });
  locate();
  void tell();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useSos = () => useSyncExternalStore(subscribe, () => sos, () => IDLE);