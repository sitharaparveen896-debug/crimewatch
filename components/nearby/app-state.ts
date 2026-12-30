import { useSyncExternalStore } from "react";

/**
 * Whether the site runs inside the Android app, and whether nearby alerts are on
 * there. The app says so in the address it opens (android/…/MainActivity.java).
 * Kept per tab, because the app shares other storage with the phone's browser.
 */
type AppState = "browser" | "off" | "on";
const KEY = "cw-app-nearby";
const PACKAGE = "app.vercel.crimewatch_two.twa";
const listeners = new Set<() => void>();
const VERSION_KEY = "cw-app-version";
let state: AppState | null = null;

function read(): AppState {
  if (state) return state;
  try {
    const v = sessionStorage.getItem(KEY);
    state = v === "on" || v === "off" ? v : "browser";
  } catch {
    state = "browser";
  }
  return state;
}

/** Takes the app's note out of the address, so a shared link does not carry it. */
export function readLaunch() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("app")) return;
  state = url.searchParams.get("nearby") === "1" ? "on" : "off";
  try {
    sessionStorage.setItem(KEY, state);
    sessionStorage.setItem(VERSION_KEY, String(Number(url.searchParams.get("app")) || 0));
  } catch {
    /* storage blocked: it holds until the page is reloaded */
  }
  url.searchParams.delete("app");
  url.searchParams.delete("nearby");
  window.history.replaceState(window.history.state, "", url);
  listeners.forEach((l) => l());
}

/** From this version on, the app shows "near-…" notifications of the site in the colour and sound of the level. */
const LEVELS_VERSION = 4;
export function appShowsLevels(): boolean {
  try {
    return Number(sessionStorage.getItem(VERSION_KEY)) >= LEVELS_VERSION;
  } catch {
    return false;
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useAppState = (): AppState => useSyncExternalStore(subscribe, read, () => "browser");

/** Opens the app's own screen for nearby alerts (android/…/NearbyActivity.java). */
export const nearbySettingsLink = (lang: string) => `intent://nearby?lang=${lang}#Intent;scheme=crimewatch;package=${PACKAGE};end`;
