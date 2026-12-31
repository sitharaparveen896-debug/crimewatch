"use client";

import { useCallback, useEffect, useState } from "react";
import { SosCard } from "@/components/sos/SosCard";
import { WalkMap } from "@/components/walk/WalkMap";
import { apiFetch } from "@/lib/api-client";
import { isLive, type SosView } from "@/lib/sos-alert";

const POLL_MS = 5_000;

function usePolled(load: () => Promise<boolean>) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let here = true;
    const next = async () => {
      const more = document.visibilityState === "visible" ? await load() : true;
      if (here && more) timer = setTimeout(next, POLL_MS);
    };
    timer = setTimeout(next, 0);
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [load]);
}

/** All SOS alerts for staff, open ones first. */
export function SosBoard() {
  const [alerts, setAlerts] = useState<SosView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const res = await apiFetch<{ alerts: SosView[] }>("/api/sos?all=1", { cache: "no-store" });
    setFailed(!res.ok);
    if (res.ok) setAlerts(res.data.alerts);
    return true;
  }, []);
  usePolled(load);

  if (!alerts) return failed ? <Offline /> : <div aria-busy="true" aria-label="Loading" className="card h-48" />;
  const open = alerts.filter((a) => isLive(a.status));
  const over = alerts.filter((a) => !isLive(a.status));
  return (
    <div className="space-y-6">
      {failed && <Offline />}
      <section aria-labelledby="sos-open" className="space-y-3">
        <h2 id="sos-open" className="section-title text-ink">
          Open now
        </h2>
        {open.length === 0 && <p className="card p-4 text-base text-muted">No open SOS alerts. A new one appears here with a siren.</p>}
        <div className="grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
          {open.map((a) => (
            <SosCard key={a.id} alert={a} staff link onDone={() => void load()} />
          ))}
        </div>
      </section>
      {over.length > 0 && (
        <section aria-labelledby="sos-over" className="space-y-3">
          <h2 id="sos-over" className="section-title text-ink">
            Last 30 days
          </h2>
          <div className="grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
            {over.map((a) => (
              <SosCard key={a.id} alert={a} link />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** One alert with its map, for staff and for trusted contacts. */
export function SosLive({ id, staff }: { id: string; staff: boolean }) {
  const [alert, setAlert] = useState<SosView | null>(null);
  const [problem, setProblem] = useState<"gone" | "offline" | null>(null);
  const load = useCallback(async () => {
    const res = await apiFetch<{ alert: SosView }>(`/api/sos/${id}`, { cache: "no-store" });
    if (res.ok) setAlert(res.data.alert);
    const gone = !res.ok && res.error.status === 404;
    setProblem(res.ok ? null : gone ? "gone" : "offline");
    return !gone && !(res.ok && !isLive(res.data.alert.status));
  }, [id]);
  usePolled(load);

  if (problem === "gone")
    return (
      <p role="alert" className="card p-4 text-lg font-semibold">
        This SOS alert was not found.
      </p>
    );
  if (!alert) return problem ? <Offline /> : <div aria-busy="true" aria-label="Loading" className="card h-96" />;
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-4">
      <div className="order-2 lg:order-none">{alert.spot && <WalkMap dest={null} me={alert.spot} meLabel="Location of the person" follow />}</div>
      <div className="order-1 space-y-3 lg:order-none">
        {problem && <Offline />}
        <SosCard alert={alert} staff={staff} onDone={() => void load()} />
        <a href="tel:112" className="btn btn-secondary min-h-14 w-full text-lg">
          Call 112
        </a>
      </div>
    </div>
  );
}

function Offline() {
  return (
    <p role="alert" className="field-error">
      No connection. Trying again…
    </p>
  );
}