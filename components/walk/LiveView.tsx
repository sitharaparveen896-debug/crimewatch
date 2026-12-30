"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, Phone, Timer } from "lucide-react";
import { playChime } from "@/components/nearby/chime";
import { useNow } from "@/components/walk/walk-store";
import { WalkMap } from "@/components/walk/WalkMap";
import { apiFetch } from "@/lib/api-client";
import { mapsLink } from "@/lib/sos";
import { clock, showTime, type WalkStatus, type WalkView } from "@/lib/walk";
import { readWalkLink, unseal } from "@/lib/walk-crypto";

const POLL_MS = 8000;
const STALE_MS = 90_000;
const RED = "bg-[#d3121f] text-white";

const SAY: Record<WalkStatus, [title: string, text: string, fill: string]> = {
  WALKING: ["On the way", "No problem reported.", "tone-fill tone-teal"],
  OFF_ROUTE: ["Away from the route", "They were asked if they are okay.", "tone-fill tone-orange"],
  LATE: ["Arrival time is up", "They were asked if they arrived.", "tone-fill tone-orange"],
  NO_ANSWER: ["No answer", "They did not answer the safety question. Call them now.", RED],
  SOS: ["Asked for help", "They used Emergency SOS. Call them now, or call 112.", RED],
  ARRIVED: ["Arrived safely", "They confirmed that they arrived.", "tone-fill tone-teal"],
  STOPPED: ["Sharing has ended", "They stopped the walk or the sharing. If you are worried, call them.", "tone-fill tone-blue"],
};
const URGENT: WalkStatus[] = ["OFF_ROUTE", "LATE", "NO_ANSWER", "SOS"];

interface Seen {
  view: WalkView;
  /** When the phone sent it, on this device's clock. */
  sentAt: number;
}

/** The page behind a live link. The key in the link stays in this browser. */
export default function LiveView() {
  const now = useNow();
  const [seen, setSeen] = useState<Seen | null>(null);
  const [problem, setProblem] = useState<"gone" | "offline" | null>(null);
  const before = useRef<WalkStatus | null>(null);

  useEffect(() => {
    let here = true;
    let done = false;
    let busy = false;
    async function load() {
      if (busy || done || document.visibilityState !== "visible") return;
      const link = readWalkLink(window.location.hash);
      if (!link) return setProblem("gone");
      busy = true;
      try {
        const res = await apiFetch<{ data: string; ended: boolean; age: number }>(`/api/walk/${link.id}`, { cache: "no-store" });
        if (!here) return;
        if (!res.ok) {
          done = res.error.status === 404;
          return setProblem(done ? "gone" : "offline");
        }
        const view = await unseal<WalkView>(link.key, res.data.data);
        if (!here) return;
        done = res.data.ended;
        setProblem(null);
        setSeen({ view, sentAt: Date.now() - res.data.age });
        if (view.status !== before.current && URGENT.includes(view.status)) {
          playChime(view.status === "SOS" || view.status === "NO_ANSWER" ? "CRITICAL" : "HIGH");
          navigator.vibrate?.([300, 100, 300]);
        }
        before.current = view.status;
      } catch {
        done = true; // wrong key: asking again does not help
        if (here) setProblem("gone");
      } finally {
        busy = false;
      }
    }
    const again = () => {
      done = false;
      before.current = null;
      setSeen(null);
      void load();
    };
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    document.addEventListener("visibilitychange", load);
    window.addEventListener("hashchange", again);
    return () => {
      here = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("hashchange", again);
    };
  }, []);

  if (problem === "gone" && !seen) {
    return (
      <section role="alert" className="card mx-auto max-w-xl space-y-2 p-4">
        <h2 className="card-title text-ink">This live link does not work</h2>
        <p className="text-base text-muted">The walk is over, or the link is not complete. Ask for a new link, or call the person.</p>
      </section>
    );
  }
  if (!seen) {
    return (
      <p role="status" className="card p-4 text-lg font-semibold">
        {problem === "offline" ? "No connection. Trying again…" : "Loading the walk…"}
      </p>
    );
  }

  const { view, sentAt } = seen;
  const [title, text, fill] = SAY[view.status];
  const over = view.status === "ARRIVED" || view.status === "STOPPED";
  const remaining = view.eta - view.at - (now - sentAt);
  /** Age of the location: how old it was when sent, plus the time since. */
  const age = view.pos ? view.at - view.pos.time + (now - sentAt) : now - sentAt;
  const stale = !over && (age > STALE_MS || now - sentAt > STALE_MS);
  const ago = age < 60_000 ? `Location from ${Math.max(0, Math.round(age / 1000))} seconds ago` : `Location from ${Math.floor(age / 60_000)} minutes ago`;

  const head = (
    <div role="status" className={`space-y-1 rounded-2xl p-3 sm:px-4 lg:col-span-2 ${fill}`}>
      <h2 className="font-display text-2xl leading-tight font-extrabold">{title}</h2>
      <p className="text-lg leading-snug font-semibold">{text}</p>
    </div>
  );
  const panel = (
    <section aria-label="Live walk" className="card h-fit">
      <div className="space-y-3 p-3 sm:p-4">
        <p className="text-lg font-bold break-words text-ink">{`Destination: ${view.to}`}</p>
        {!over && (
          <>
            {stale && (
              <p role="alert" className="field-error">
                No new location. The phone may be locked, without signal or out of battery. Call them if you are worried.
              </p>
            )}
            {remaining > 0 ? (
              <p className="flex items-center gap-2 text-ink">
                <Timer aria-hidden className="size-6 shrink-0" />
                <span data-i18n="raw" data-timer className="font-display text-2xl leading-none font-extrabold tabular-nums">
                  {clock(remaining)}
                </span>
              </p>
            ) : (
              <p role="alert" className="field-error">
                The arrival time has passed and they have not confirmed that they arrived.
              </p>
            )}
            <p className="text-base text-muted">{`Arrive by ${showTime(sentAt + view.eta - view.at)}`}</p>
            {view.pos && (
              <>
                <p className="text-base text-muted">{ago}</p>
                <p className="text-base text-muted">{`Accurate to about ${view.pos.acc} metres`}</p>
                <a href={mapsLink(view.pos.lat, view.pos.lng)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary w-full">
                  <ExternalLink aria-hidden className="size-[18px]" /> Open in Google Maps
                </a>
              </>
            )}
            <a href="tel:112" className="btn min-h-14 w-full bg-[#d3121f] text-lg text-white hover:bg-[#a50d18]">
              <Phone aria-hidden className="size-5" /> Call 112
            </a>
            {problem && <p className="text-base font-semibold text-danger-ink">No connection. Trying again…</p>}
            <p className="text-sm text-muted">Keep this page open. It updates by itself, and sounds when something changes.</p>
          </>
        )}
      </div>
    </section>
  );

  if (over) {
    return (
      <div data-walk={view.status} className="mx-auto max-w-xl space-y-3">
        {head}
        {panel}
      </div>
    );
  }
  return (
    <div data-walk={view.status} className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-4">
      {head}
      <WalkMap dest={view.dest ?? null} route={view.route} trail={view.trail} me={view.pos ?? null} meLabel="Their location" follow />
      {panel}
    </div>
  );
}
