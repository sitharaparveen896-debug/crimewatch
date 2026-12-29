"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { useT } from "@/lib/i18n/client";
import { readPushState, turnPushOff, turnPushOn, type PushState } from "@/components/push/push-client";

const HINT: Record<PushState, string> = {
  loading: "Safety alerts for Kochi, even when the site is closed.",
  off: "Safety alerts for Kochi, even when the site is closed.",
  on: "On. This device gets safety alerts and news about your own reports.",
  blocked: "Notifications are blocked. Allow them for this site in your browser or phone settings.",
  "needs-install": "On iPhone, first add this site to your home screen from the Share menu, then open it from there.",
  unsupported: "This browser cannot show notifications.",
};

/** Turns phone notifications on or off for this device. */
export function PushToggle({ className = "" }: { className?: string }) {
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const t = useT();

  useEffect(() => {
    let here = true;
    void readPushState().then((s) => here && setState(s));
    return () => {
      here = false;
    };
  }, []);

  async function change() {
    if (busy) return;
    setBusy(true);
    const error = state === "on" ? await turnPushOff() : await turnPushOn({ title: t("Notifications are on"), body: t("You will get safety alerts for Kochi here.") });
    setState(await readPushState());
    setBusy(false);
    if (error) toast(error, "error");
  }

  return (
    <section aria-label="Phone notifications" className={`tile tone-orange flex flex-wrap items-center gap-3 p-3 ${className}`}>
      <span className="tone-fill grid size-10 shrink-0 place-items-center rounded-xl">
        <BellRing aria-hidden className="size-5" />
      </span>
      <div className="min-w-0 flex-1 basis-44">
        <p className="font-display text-base font-bold text-ink">Phone notifications</p>
        <p role="status" className="text-sm text-muted">
          {HINT[state]}
        </p>
      </div>
      {(state === "off" || state === "on") && (
        <button type="button" onClick={change} disabled={busy} className={`btn ${state === "on" ? "btn-secondary" : "btn-primary"}`}>
          {busy ? "Please wait…" : state === "on" ? "Turn off" : "Turn on"}
        </button>
      )}
    </section>
  );
}
