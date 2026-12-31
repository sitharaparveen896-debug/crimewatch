"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { apiFetch } from "@/lib/api-client";
import { relativeTime } from "@/lib/format";
import { mapsLink, showPhone } from "@/lib/sos";
import { isLive, type SosStatus, type SosView } from "@/lib/sos-alert";
import { showTime } from "@/lib/walk";

const SAY: Record<SosStatus, [text: string, fill: string]> = {
  OPEN: ["Needs help now", "bg-[#d3121f] text-white"],
  RESPONDING: ["Somebody is responding", "tone-fill tone-orange"],
  CLOSED: ["Closed", "tone-fill tone-blue"],
  CANCELLED: ["They said they are safe.", "tone-fill tone-teal"],
};

/** One SOS alert: who, where and what to do. Staff can also answer it. */
export function SosCard({ alert, staff = false, link = false, onDone }: { alert: SosView; staff?: boolean; /** With a way to the page of this alert. */ link?: boolean; onDone?: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { person, spot, status } = alert;
  const [say, fill] = SAY[status];

  async function act(action: "respond" | "close") {
    setBusy(true);
    const res = await apiFetch(`/api/sos/${alert.id}`, { method: "PATCH", json: { action } });
    setBusy(false);
    if (!res.ok) toast(res.error.error, "error");
    onDone?.();
  }

  return (
    <article data-sos={status} className="card overflow-hidden">
      <header className={`p-3 ${fill}`}>
        <p className="text-base font-semibold">{say}</p>
        <h3 className="font-display text-2xl leading-tight font-extrabold break-words">{person ? <span data-i18n="raw">{person.name}</span> : "Person without an account"}</h3>
        <p className="text-base">{`Pressed SOS ${relativeTime(alert.at)}`}</p>
      </header>
      <div className="space-y-2.5 p-3 text-base">
        {spot ? (
          <>
            <p className="flex items-start gap-2 font-semibold text-ink">
              <MapPin aria-hidden className="mt-0.5 size-5 shrink-0 text-[#d3121f]" />
              <span className="min-w-0">
                {alert.area && <span className="block">{`Near ${alert.area}`}</span>}
                <span data-i18n="raw" className="block tabular-nums">
                  {spot.lat.toFixed(6)}, {spot.lng.toFixed(6)}
                </span>
                <span className="block font-normal text-muted">{`Accurate to about ${spot.metres} metres, at ${showTime(Date.parse(spot.at))}.`}</span>
              </span>
            </p>
            <a href={mapsLink(spot.lat, spot.lng)} target="_blank" rel="noopener noreferrer" className="btn btn-primary min-h-14 w-full">
              <ExternalLink aria-hidden className="size-5" /> Open in Google Maps
            </a>
          </>
        ) : (
          <p className="font-semibold text-ink">{isLive(status) ? "The location is not known yet. It appears here as soon as the phone finds it." : "The location was not found."}</p>
        )}
        {person?.phone && (
          <a href={`tel:+${person.phone}`} className="btn btn-secondary min-h-14 w-full">
            <Phone aria-hidden className="size-5" /> <span data-i18n="raw">{showPhone(person.phone)}</span>
          </a>
        )}
        {person && !person.phone && <p className="text-muted">No phone number in this account.</p>}
        {person?.email && (
          <a href={`mailto:${person.email}`} className="flex items-center gap-2 text-muted hover:underline">
            <Mail aria-hidden className="size-5 shrink-0" />
            <span data-i18n="raw" className="min-w-0 break-all">
              {person.email}
            </span>
          </a>
        )}
        {alert.handledBy && (
          <p className="text-muted">
            Answered by <strong data-i18n="exact">{alert.handledBy}</strong>
          </p>
        )}
        {staff && isLive(status) && (
          <div className="flex flex-wrap gap-2">
            {status === "OPEN" && (
              <button type="button" onClick={() => void act("respond")} disabled={busy} className="btn min-h-14 min-w-min flex-1 bg-[#d3121f] text-lg text-white hover:bg-[#a50d18]">
                <Check aria-hidden className="size-6" /> I am responding
              </button>
            )}
            {status === "RESPONDING" && (
              <button type="button" onClick={() => void act("close")} disabled={busy} className="btn btn-primary min-h-14 min-w-min flex-1">
                <ShieldCheck aria-hidden className="size-6" /> Close this SOS
              </button>
            )}
          </div>
        )}
        {link && (
          <Link href={`/sos/${alert.id}`} className="btn btn-secondary w-full">
            Show on the map
          </Link>
        )}
      </div>
    </article>
  );
}