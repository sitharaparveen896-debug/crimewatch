"use client";

import { createElement, useSyncExternalStore, type ComponentProps, type ElementType, type ReactNode } from "react";
import Link from "next/link";
import { createTranslator, isLocale, LANG_KEY, type Dictionary, type Locale, type Translate } from "@/lib/i18n/core";

/**
 * The chosen language lives in this browser. The server always sends English,
 * and every text switches as soon as the dictionary has loaded.
 */
const LOADERS: Record<Exclude<Locale, "en">, () => Promise<{ default: Dictionary }>> = {
  ml: () => import("./ml.json"),
  ta: () => import("./ta.json"),
  hi: () => import("./hi.json"),
};

const same: Translate = (s) => s;
const ENGLISH: { locale: Locale; t: Translate } = { locale: "en", t: same };
let state = ENGLISH;
let latest = 0;
const listeners = new Set<() => void>();

function readChoice(): Locale {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return isLocale(v) ? v : "en";
  } catch {
    return "en";
  }
}

/** Resolves to false when the language could not be loaded. */
export async function setLocale(locale: Locale): Promise<boolean> {
  const mine = ++latest;
  try {
    const next = locale === "en" ? ENGLISH : { locale, t: createTranslator((await LOADERS[locale]()).default) };
    if (mine !== latest) return true; // another language was picked meanwhile
    state = next;
  } catch {
    return false;
  }
  document.documentElement.lang = locale;
  try {
    localStorage.setItem(LANG_KEY, locale);
  } catch {
    /* storage blocked: the choice lasts until the page is closed */
  }
  listeners.forEach((l) => l());
  return true;
}

if (typeof window !== "undefined") {
  const choice = readChoice();
  if (choice !== "en") void setLocale(choice);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const useI18n = () => useSyncExternalStore(subscribe, () => state, () => ENGLISH);

export const useLocale = (): Locale => useI18n().locale;
/** For text that React does not render, such as map labels. */
export const useT = (): Translate => useI18n().t;

/** One piece of visible text. Added by the JSX runtime (jsx-runtime.ts), not by hand. */
export function Tx({ s, exact }: { s: string; exact?: boolean }): ReactNode {
  return useI18n().t(s, exact);
}

export const TEXT_PROPS = ["aria-label", "placeholder", "alt", "title"] as const;

/** An element whose attributes (or option text) need translating. Also added by the JSX runtime. */
export function TxHost({ as, ...props }: { as: ElementType; [prop: string]: unknown }): ReactNode {
  const { t } = useI18n();
  const out: Record<string, unknown> = { ...props };
  for (const p of TEXT_PROPS) if (typeof out[p] === "string") out[p] = t(out[p]);
  if (as === "option" && typeof out.children === "string") out.children = t(out.children);
  return createElement(as, out);
}

/** Links are plain functions on the server and cannot be passed to TxHost from there. */
export function TxLink(props: ComponentProps<typeof Link>): ReactNode {
  return createElement(TxHost, { ...props, as: Link });
}
