"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, LocateFixed, MapPin, MessageSquare, Phone, Send, ShieldCheck, X } from "lucide-react";
import { sosUsed } from "@/components/sos/open";
import { dropSos, endSos, locate, pressSos, sendNow, useSos, type Sos } from "@/components/sos/sos-store";
import { useToast } from "@/components/ui/Toast";
import { liveLink } from "@/components/walk/walk-store";
import { useT } from "@/lib/i18n/client";
import { mapsLink, readContacts, smsLink, whatsappLink } from "@/lib/sos";
import { showTime } from "@/lib/walk";

/**
 * Emergency SOS. Opening it is pressing SOS: after 3 seconds the alert goes to all
 * admin and police accounts and to the trusted accounts, and nothing is asked.
 * Calling 112 and messages to phone numbers stay the person's own taps, because a
 * website cannot do those.
 */
export default function SosDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sos = useSos();

  useEffect(() => {
    const el = dialog.current;
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    el?.showModal();
    pressSos();
    return () => {
      document.documentElement.style.overflow = scroll;
      el?.close();
    };
  }, []);

  function close() {
    dropSos(); // before it is sent, closing stops it; afterwards the alert goes on
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="sos-title"
      data-phase={sos.phase}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="sos m-auto h-dvh max-h-none w-full max-w-none flex-col overflow-hidden bg-surface p-0 text-ink backdrop:bg-ink/70 open:flex sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:max-w-lg sm:rounded-3xl"
    >
      <header className="flex shrink-0 items-center gap-3 bg-[#d3121f] p-3 text-white">
        <h2 id="sos-title" className="min-w-0 flex-1 font-display text-2xl leading-tight font-extrabold">
          Emergency SOS
        </h2>
        <button type="button" onClick={close} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[#a50d18] hover:bg-[#ffe3e5]">
          <X aria-hidden className="size-6" />
        </button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {sos.phase === "count" ? <Countdown left={sos.left} onCancel={close} /> : <Sent sos={sos} onClose={close} />}
      </div>
    </dialog>
  );
}

function Countdown({ left, onCancel }: { left: number; onCancel: () => void }) {
  return (
    <section className="space-y-4 text-center">
      <p role="status" className="text-xl font-bold">
        Sending your SOS now
      </p>
      <p data-i18n="raw" aria-hidden className="font-display text-[7rem] leading-none font-extrabold text-[#d3121f] tabular-nums">
        {left}
      </p>
      <button type="button" onClick={onCancel} className="btn btn-secondary min-h-20 w-full text-2xl">
        Cancel
      </button>
      <button type="button" onClick={sendNow} className="btn min-h-14 w-full bg-[#d3121f] text-lg text-white hover:bg-[#a50d18]">
        Send now
      </button>
      <Call />
    </section>
  );
}

function Call() {
  return (
    <a href="tel:112" onClick={sosUsed} className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-[#d3121f] px-4 py-3 text-center font-display text-2xl leading-tight font-extrabold text-white hover:bg-[#a50d18]">
      <Phone aria-hidden className="size-7 shrink-0" /> Call 112
    </a>
  );
}

function Sent({ sos, onClose }: { sos: Sos; onClose: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { phase, where, status } = sos;
  const spot = where.state === "found" ? where.spot : null;

  if (phase === "safe" || phase === "over") {
    return (
      <section className="space-y-4 text-center">
        <span className="tone-fill tone-teal mx-auto grid size-16 place-items-center rounded-full">
          <ShieldCheck aria-hidden className="size-9" />
        </span>
        <p role="status" className="text-xl font-bold">
          {phase === "safe" ? "Your SOS has ended. Everyone sees that you are safe." : "Your SOS was closed by the police or an admin."}
        </p>
        <button type="button" onClick={onClose} className="btn btn-primary min-h-14 w-full">
          Close
        </button>
        <Call />
      </section>
    );
  }

  async function safe() {
    setBusy(true);
    const done = await endSos();
    setBusy(false);
    if (!done) toast("No connection. Please try again.", "error");
  }

  return (
    <>
      <div role="status" className={`tile space-y-1 p-3 text-base ${phase === "sent" ? "tone-teal" : "tone-orange"}`}>
        {phase === "sent" ? (
          <>
            <p className="flex items-center gap-2 text-xl font-bold">
              <Check aria-hidden className="tone-ink size-6 shrink-0" />
              <span className="min-w-0">{status === "RESPONDING" ? "Somebody is responding to your SOS" : "Your SOS was sent"}</span>
            </p>
            <p>The CrimeWatch police and admin accounts and your trusted accounts were alerted.</p>
            {!sos.signedIn && <p className="font-semibold">You are not logged in, so your name was not sent.</p>}
          </>
        ) : (
          <p className="text-xl font-bold">{phase === "refused" ? "Your SOS was not sent. Call 112." : "Sending your SOS…"}</p>
        )}
        {sos.problem && <p className="font-semibold">{sos.problem}</p>}
      </div>
      {phase === "refused" && (
        <button type="button" onClick={sendNow} className="btn btn-secondary w-full">
          Try again
        </button>
      )}

      <section className="space-y-1.5">
        <Call />
        <p className="text-sm text-muted">In danger, call 112 as well. CrimeWatch does not replace the emergency service.</p>
      </section>

      <section aria-labelledby="sos-where" className="tile tone-blue space-y-2 p-3 text-base">
        <h3 id="sos-where" className="card-title text-ink">
          Your location
        </h3>
        {where.state === "searching" && <p className="font-semibold">Finding your location…</p>}
        {where.state === "failed" && (
          <>
            <p className="font-semibold">{where.why}</p>
            <button type="button" onClick={locate} className="btn tone-fill w-full">
              <LocateFixed aria-hidden className="size-5" /> Try again
            </button>
          </>
        )}
        {spot && (
          <>
            <p className="flex items-center gap-2 font-semibold">
              <MapPin aria-hidden className="tone-ink size-5 shrink-0" />
              <span data-i18n="raw" data-spot className="tabular-nums">
                {spot.lat.toFixed(6)}, {spot.lng.toFixed(6)}
              </span>
            </p>
            <p>{`Accurate to about ${spot.acc} metres, at ${showTime(spot.time)}.`}</p>
            <a href={mapsLink(spot.lat, spot.lng)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary w-full">
              <ExternalLink aria-hidden className="size-[18px]" /> Check it in Google Maps
            </a>
          </>
        )}
        <p className="text-sm text-muted">Your newest location is sent while this app stays open.</p>
      </section>

      <Messages sos={sos} />

      {phase === "sent" && (
        <button type="button" onClick={() => void safe()} disabled={busy} className="btn btn-primary min-h-14 w-full text-lg">
          <ShieldCheck aria-hidden className="size-6" /> I am safe, end the SOS
        </button>
      )}
    </>
  );
}

/** Ready-made messages to the phone numbers kept on this device. */
function Messages({ sos }: { sos: Sos }) {
  const t = useT();
  const [contacts] = useState(readContacts);
  const [opened, setOpened] = useState<string[]>([]);
  const spot = sos.where.state === "found" ? sos.where.spot : null;
  const live = liveLink();
  const message = [
    t("EMERGENCY. I need help. Please call me now."),
    ...(spot ? [`${t("My location:")} ${mapsLink(spot.lat, spot.lng)}`, t(`Accurate to about ${spot.acc} metres, at ${showTime(spot.time)}.`)] : [t("I could not get my location.")]),
    // A shared walk goes on showing where the person is.
    ...(live ? [`${t("Follow me live:")} ${live}`] : []),
  ].join("\n");

  return (
    <section aria-labelledby="sos-send" className="space-y-2">
      <h3 id="sos-send" className="card-title text-ink">
        Message your phone contacts
      </h3>
      {contacts.map((c) => (
        <div key={c.id} data-contact className="flex flex-wrap items-center gap-2 rounded-2xl p-2 pl-3 ring-1 ring-edge-strong">
          <span data-i18n="raw" className="min-w-24 flex-1 truncate text-lg font-bold">
            {c.name}
          </span>
          <a
            href={whatsappLink(message, c.phone)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpened((o) => [...o, c.id])}
            className="btn bg-[#0b7a4b] text-white hover:bg-[#075c38]"
          >
            {opened.includes(c.id) ? <Check aria-hidden className="size-[18px]" /> : <Send aria-hidden className="size-[18px]" />} <span data-i18n="raw">WhatsApp</span>
          </a>
          <a href={smsLink(message, c.phone)} className="btn btn-secondary">
            <MessageSquare aria-hidden className="size-[18px]" /> <span data-i18n="raw">SMS</span>
          </a>
        </div>
      ))}
      <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer" data-any className="btn btn-secondary w-full">
        <Send aria-hidden className="size-[18px]" /> Choose people in WhatsApp
      </a>
      <p className="text-sm text-muted">WhatsApp opens with the message. Press send there.</p>
    </section>
  );
}