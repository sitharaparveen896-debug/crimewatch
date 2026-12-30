"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { BookUser, Check, ExternalLink, LocateFixed, MapPin, MessageSquare, Phone, Send, Trash2, UserPlus, X } from "lucide-react";
import { sosUsed } from "@/components/sos/open";
import { getWalk, liveLink } from "@/components/walk/walk-store";
import { useT } from "@/lib/i18n/client";
import { showTime } from "@/lib/walk";
import { cleanPhone, mapsLink, MAX_CONTACTS, readContacts, saveContacts, showPhone, smsLink, whatsappLink, type TrustedContact } from "@/lib/sos";

interface Spot {
  lat: number;
  lng: number;
  metres: number;
  time: string;
}
type Where = { state: "ask" | "searching" } | { state: "found"; spot: Spot } | { state: "failed"; why: string };

/** Contact picker of Chrome on Android; other browsers do not have it. */
type Picker = { select(what: string[], options: { multiple: boolean }): Promise<{ name?: string[]; tel?: string[] }[]> };
/** During a walk the location is known already: no waiting in an emergency. */
function walkSpot(): Where {
  const walk = getWalk();
  const pos = walk && !walk.ended ? walk.pos : null;
  if (!pos || Date.now() - pos.time > 3 * 60_000) return { state: "ask" };
  return { state: "found", spot: { lat: pos.lat, lng: pos.lng, metres: pos.acc, time: showTime(pos.time) } };
}

const picker = () => (navigator as Navigator & { contacts?: Picker }).contacts;

/**
 * Emergency SOS. Three steps the person confirms one by one: call 112, find the
 * location, send it. A website can open the dialler and WhatsApp with everything
 * filled in, but the last tap (call, send) is always the person's own.
 * Location and contacts stay on the device; our server receives neither.
 */
export default function SosDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const watch = useRef<number | null>(null);
  const [where, setWhere] = useState<Where>(walkSpot);
  const [contacts, setContacts] = useState<TrustedContact[]>(readContacts);
  const [opened, setOpened] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const stop = useCallback(() => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
  }, []);

  const locate = useCallback(() => {
    stop();
    if (!("geolocation" in navigator)) return setWhere({ state: "failed", why: "This browser cannot share a location." });
    setWhere((now) => (now.state === "found" ? now : { state: "searching" }));
    // Follows the phone while the screen is open: the first fix is often rough and gets better.
    watch.current = navigator.geolocation.watchPosition(
      (p) =>
        setWhere({
          state: "found",
          spot: { lat: p.coords.latitude, lng: p.coords.longitude, metres: Math.max(1, Math.round(p.coords.accuracy)), time: showTime(p.timestamp) },
        }),
      (e) =>
        setWhere((now) =>
          now.state === "found" && e.code !== e.PERMISSION_DENIED
            ? now
            : { state: "failed", why: e.code === e.PERMISSION_DENIED ? "Your location is off for this site. Allow it in the browser or phone settings, then try again." : "Your location could not be found. Turn on Location in your phone, or move near a window, and try again." },
        ),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  }, [stop]);

  useEffect(() => {
    const el = dialog.current;
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    el?.showModal();
    let here = true;
    // Allowed before: no question comes up, so the search can start at once.
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((p) => here && p.state === "granted" && locate())
      .catch(() => {});
    return () => {
      here = false;
      stop();
      document.documentElement.style.overflow = scroll;
      el?.close();
    };
  }, [locate, stop]);

  const spot = where.state === "found" ? where.spot : null;
  const live = liveLink();
  const message = [
    t("EMERGENCY. I need help. Please call me now."),
    ...(spot ? [`${t("My location:")} ${mapsLink(spot.lat, spot.lng)}`, t(`Accurate to about ${spot.metres} metres, at ${spot.time}.`)] : [t("I could not get my location.")]),
    // A shared walk goes on showing where the person is.
    ...(live ? [`${t("Follow me live:")} ${live}`] : []),
  ].join("\n");
  /** Not before the location is there, or it is clear that there will be none. */
  const ready = where.state === "found" || where.state === "failed";

  function keep(list: TrustedContact[]) {
    setContacts(list);
    setProblem(saveContacts(list) ? null : "This browser does not let us save contacts. They stay only until you close this screen.");
  }

  function add(e: FormEvent) {
    e.preventDefault();
    const number = cleanPhone(phone);
    if (!name.trim()) return setProblem("Enter a name.");
    if (!number) return setProblem("Enter a mobile number with 10 digits, or with the country code, such as +971.");
    if (contacts.some((c) => c.phone === number)) return setProblem("This number is already in your list.");
    keep([...contacts, { id: crypto.randomUUID(), name: name.trim().slice(0, 40), phone: number }]);
    setName("");
    setPhone("");
    setAdding(false);
  }

  async function pick() {
    try {
      const [person] = (await picker()?.select(["name", "tel"], { multiple: false })) ?? [];
      if (!person) return;
      setName(person.name?.[0] ?? "");
      setPhone(person.tel?.[0] ?? "");
      setProblem(null);
    } catch {
      setProblem("Your phone contacts could not be opened. Type the number instead.");
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="sos-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="sos m-auto h-dvh max-h-none w-full max-w-none flex-col overflow-hidden bg-surface p-0 text-ink backdrop:bg-ink/70 open:flex sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:max-w-lg sm:rounded-3xl"
    >
      <header className="flex shrink-0 items-start gap-3 bg-[#d3121f] p-3 text-white">
        <div className="min-w-0 flex-1">
          <h2 id="sos-title" className="font-display text-2xl leading-tight font-extrabold">
            Emergency SOS
          </h2>
          <p className="text-base leading-snug">Nothing is called or sent until you confirm it.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[#a50d18] hover:bg-[#ffe3e5]">
          <X aria-hidden className="size-6" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <section className="space-y-1.5">
          <a href="tel:112" onClick={sosUsed} className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-[#d3121f] px-4 py-3 text-center font-display text-2xl leading-tight font-extrabold text-white hover:bg-[#a50d18]">
            <Phone aria-hidden className="size-7 shrink-0" /> Call 112
          </a>
          <p className="text-sm text-muted">Opens your phone with 112 filled in. Press call there.</p>
        </section>

        <section aria-labelledby="sos-where" className="space-y-2">
          <h3 id="sos-where" className="card-title text-ink">
            Your location
          </h3>
          <div role="status" className="tile tone-blue space-y-2 rounded-2xl p-3 text-base">
            {where.state === "ask" && <p>Your phone will ask for permission. Your location goes only to the people you send it to, not to us.</p>}
            {where.state === "searching" && <p className="font-semibold">Finding your location…</p>}
            {where.state === "failed" && <p className="font-semibold">{where.why}</p>}
            {spot && (
              <>
                <p className="flex items-center gap-2 font-semibold">
                  <MapPin aria-hidden className="tone-ink size-5 shrink-0" />
                  <span data-i18n="raw" className="tabular-nums">
                    {spot.lat.toFixed(6)}, {spot.lng.toFixed(6)}
                  </span>
                </p>
                <p>{`Accurate to about ${spot.metres} metres, at ${spot.time}.`}</p>
                <a href={mapsLink(spot.lat, spot.lng)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary w-full">
                  <ExternalLink aria-hidden className="size-[18px]" /> Check it in Google Maps
                </a>
              </>
            )}
            {(where.state === "ask" || where.state === "failed") && (
              <button type="button" onClick={locate} className="btn tone-fill w-full">
                <LocateFixed aria-hidden className="size-5" /> {where.state === "ask" ? "Get my location" : "Try again"}
              </button>
            )}
          </div>
        </section>

        <section aria-labelledby="sos-send" className="space-y-2">
          <h3 id="sos-send" className="card-title text-ink">
            Send it to trusted contacts
          </h3>
          {ready ? (
            <>
              <p data-i18n="raw" data-message className="rounded-2xl bg-tint p-3 text-base break-words whitespace-pre-line">
                {message}
              </p>
              <p className="text-sm text-muted">WhatsApp opens with this message. Press send there.</p>
            </>
          ) : (
            <p className="text-base text-muted">Get your location first. Then you can send it.</p>
          )}

          {contacts.length > 0 && (
            <ul className="space-y-2">
              {contacts.map((c) => (
                <li key={c.id} className="space-y-2 rounded-2xl p-3 ring-1 ring-edge-strong">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p data-i18n="raw" className="truncate text-lg leading-tight font-bold">
                        {c.name}
                      </p>
                      <p data-i18n="raw" className="text-sm text-muted tabular-nums">
                        {showPhone(c.phone)}
                      </p>
                    </div>
                    <button type="button" onClick={() => keep(contacts.filter((x) => x.id !== c.id))} aria-label="Remove contact" className="grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-tint">
                      <Trash2 aria-hidden className="size-5" />
                    </button>
                  </div>
                  {ready && (
                    <div className="flex flex-wrap gap-2">
                      <a href={whatsappLink(message, c.phone)} target="_blank" rel="noopener noreferrer" onClick={() => {
                          sosUsed();
                          setOpened((o) => [...o, c.id]);
                        }} className="btn min-w-min flex-[2] bg-[#0b7a4b] text-white hover:bg-[#075c38]">
                        {opened.includes(c.id) ? <Check aria-hidden className="size-[18px]" /> : <Send aria-hidden className="size-[18px]" />} {opened.includes(c.id) ? "Open again" : <span data-i18n="raw">WhatsApp</span>}
                      </a>
                      <a href={smsLink(message, c.phone)} onClick={sosUsed} className="btn btn-secondary min-w-min flex-1">
                        <MessageSquare aria-hidden className="size-[18px]" /> <span data-i18n="raw">SMS</span>
                      </a>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {ready && (
            <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer" onClick={sosUsed} className="btn btn-secondary w-full">
              <Send aria-hidden className="size-[18px]" /> Choose people in WhatsApp
            </a>
          )}

          {adding ? (
            <form onSubmit={add} noValidate className="space-y-3 rounded-2xl p-3 ring-1 ring-edge-strong">
              {picker() && (
                <button type="button" onClick={() => void pick()} className="btn btn-secondary w-full">
                  <BookUser aria-hidden className="size-[18px]" /> Choose from phone contacts
                </button>
              )}
              <div>
                <label htmlFor="sos-name" className="label">
                  Name
                </label>
                <input id="sos-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" className="input" />
              </div>
              <div>
                <label htmlFor="sos-phone" className="label">
                  WhatsApp number
                </label>
                <input id="sos-phone" value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" maxLength={24} autoComplete="off" className="input" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAdding(false);
                    setProblem(null);
                  }}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save
                </button>
              </div>
            </form>
          ) : (
            contacts.length < MAX_CONTACTS && (
              <button type="button" onClick={() => setAdding(true)} className="btn btn-primary w-full">
                <UserPlus aria-hidden className="size-[18px]" /> Add a trusted contact
              </button>
            )
          )}
          {problem && (
            <p role="alert" className="field-error">
              {problem}
            </p>
          )}
          <p className="text-sm text-muted">Contacts are saved only on this device. Add only people who agreed to it.</p>
        </section>
      </div>
    </dialog>
  );
}
