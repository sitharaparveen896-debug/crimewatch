"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown, Languages } from "lucide-react";
import { LANG_KEY, LOCALES, type Locale } from "@/lib/i18n/core";
import { setLocale, useLocale, useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";

/** Runs before first paint: with another language chosen, the page waits (briefly) for its translation instead of flashing English. */
const BOOT = `try{var l=localStorage.getItem("${LANG_KEY}");if(/^(ml|ta|hi)$/.test(l)){document.documentElement.lang=l;document.documentElement.classList.add("lang-wait")}}catch(e){}`;

export function LanguageBoot() {
  return <script dangerouslySetInnerHTML={{ __html: BOOT }} />;
}

/** A real select, so phones show their own picker. */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const toast = useToast();
  const current = LOCALES.find((l) => l.code === locale) ?? LOCALES[0];

  async function change(code: Locale) {
    if (!(await setLocale(code))) toast("This language could not be loaded. Check your connection and try again.", "error");
  }

  return (
    <div className={`relative inline-flex min-h-8 items-center gap-1 rounded-lg bg-white px-2 text-sm font-semibold text-ink focus-within:ring-2 focus-within:ring-[#ffe08a] ${className}`}>
      <Languages aria-hidden className="size-4 shrink-0" />
      <span aria-hidden data-i18n="raw" className="site-lang-short sm:hidden">
        {current.short}
      </span>
      <span aria-hidden data-i18n="raw" className="hidden sm:inline">
        {current.name}
      </span>
      <ChevronDown aria-hidden className="site-lang-arrow size-3.5 shrink-0" />
      <select aria-label="Language" value={locale} onChange={(e) => void change(e.target.value as Locale)} className="absolute inset-0 w-full cursor-pointer text-base text-ink opacity-0">
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Ends the wait set by LanguageBoot, and keeps the browser tab title in the chosen language. */
export function LanguageEffects() {
  const locale = useLocale();
  const t = useT();
  const pathname = usePathname();

  useEffect(() => {
    if (locale === "en") return;
    const started = Date.now();
    const timer = setInterval(() => {
      if (document.querySelector("main [aria-busy=true]") && Date.now() - started < 2000) return;
      clearInterval(timer);
      requestAnimationFrame(() => document.documentElement.classList.remove("lang-wait"));
    }, 60);
    return () => clearInterval(timer);
  }, [locale]);

  useEffect(() => {
    if (locale === "en") return;
    let english = document.title;
    let shown = "";
    const apply = () => {
      if (document.title === shown) return;
      english = document.title;
      shown = english.split(" · ").map((p) => t(p)).join(" · ");
      if (shown !== english) document.title = shown;
    };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      watch.disconnect();
      if (document.title === shown) document.title = english;
    };
  }, [locale, t, pathname]);

  return null;
}