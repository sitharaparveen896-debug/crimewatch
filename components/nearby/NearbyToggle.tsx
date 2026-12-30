"use client";

import { MapPinned } from "lucide-react";
import { nearbySettingsLink, useAppState } from "@/components/nearby/app-state";
import { useLocale } from "@/lib/i18n/client";

/** Only inside the Android app: opens the app's screen for turning nearby alerts on or off. */
export function NearbyToggle({ className = "" }: { className?: string }) {
  const app = useAppState();
  const locale = useLocale();
  if (app === "browser") return null;
  return (
    <section aria-label="Nearby alerts" className={`tile tone-blue flex flex-wrap items-center gap-3 p-3 ${className}`}>
      <span className="tone-fill grid size-10 shrink-0 place-items-center rounded-xl">
        <MapPinned aria-hidden className="size-5" />
      </span>
      <div className="min-w-0 flex-1 basis-44">
        <p className="font-display text-base font-bold text-ink">Nearby alerts</p>
        <p className="text-sm text-muted">{app === "on" ? "On. You are told, with a sound, when you come near an area with reports or alerts." : "Get a notification with a sound when you come near an area with reports or alerts."}</p>
      </div>
      <a href={nearbySettingsLink(locale)} className={`btn ${app === "on" ? "btn-secondary" : "btn-primary"}`}>
        {app === "on" ? "Change" : "Turn on"}
      </a>
    </section>
  );
}
