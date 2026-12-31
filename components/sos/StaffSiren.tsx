"use client";

import { useCallback, useEffect, useState } from "react";
import { BellOff } from "lucide-react";
import { playChime } from "@/components/nearby/chime";
import { SosCard } from "@/components/sos/SosCard";
import { apiFetch } from "@/lib/api-client";
import type { SosView } from "@/lib/sos-alert";

const POLL_MS = 5_000;
const RING_MS = 2_500;
const KEY = "cw-sos-silenced";
const mark = (a: SosView) => `${a.id} ${a.rang}`;

function readSilenced(): string[] {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * On every page of a signed-in admin or police account: a siren and a pop-up for each
 * SOS until somebody responds or it is silenced here. Browsers allow sound only after
 * the first tap or click on the site.
 */
export default function StaffSiren() {
  const [alerts, setAlerts] = useState<SosView[]>([]);
  const [silenced, setSilenced] = useState<string[]>(readSilenced);

  const load = useCallback(async () => {
    const res = await apiFetch<{ alerts: SosView[] }>("/api/sos", { cache: "no-store" });
    if (res.ok) setAlerts(res.data.alerts);
    else if (res.error.status === 401 || res.error.status === 403) setAlerts([]);
  }, []);
  // Also in a tab in the background: a siren is for people who are not looking.
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  const ringing = alerts.filter((a) => a.status === "OPEN" && !silenced.includes(mark(a)));
  const loud = ringing.length > 0;
  useEffect(() => {
    if (!loud) return;
    const title = document.title;
    const ring = () => {
      playChime("CRITICAL");
      navigator.vibrate?.([500, 150, 500]);
      document.title = document.title.startsWith("🚨") ? title : `🚨 SOS`;
    };
    ring();
    const timer = setInterval(ring, RING_MS);
    return () => {
      clearInterval(timer);
      document.title = title;
    };
  }, [loud]);

  if (!loud) return null;
  function silence() {
    const next = [...silenced, ...ringing.map(mark)].slice(-50);
    setSilenced(next);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage blocked: silent until the page is loaded again */
    }
  }

  return (
    <div className="fixed inset-0 z-[1200] flex items-start justify-center overflow-y-auto bg-ink/70 p-2 sm:p-6">
      <section role="alertdialog" aria-label="Emergency SOS" data-siren className="w-full max-w-lg space-y-3">
        {ringing.map((a) => (
          <SosCard key={a.id} alert={a} staff link onDone={() => void load()} />
        ))}
        <button type="button" onClick={silence} className="btn min-h-14 w-full bg-white text-lg text-ink hover:bg-tint">
          <BellOff aria-hidden className="size-6" /> Silence on this device
        </button>
      </section>
    </div>
  );
}