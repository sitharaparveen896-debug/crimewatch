"use client";

import { useRef, useState } from "react";
import { BatteryWarning, Check, Copy, Footprints, LocateFixed, Minus, Plus, Send, Share2, ShieldAlert, Siren, Timer } from "lucide-react";
import { sendWalkTo, useAccounts, type Accounts } from "@/components/contacts/contacts-client";
import { PhoneContacts } from "@/components/contacts/PhoneContacts";
import { TrustedAccounts } from "@/components/contacts/TrustedAccounts";
import { LocationField } from "@/components/report/LocationField";
import { openSos } from "@/components/sos/open";
import { endSos } from "@/components/sos/sos-store";
import { useToast } from "@/components/ui/Toast";
import { findMe, findRoute, LOCATION_OFF } from "@/components/walk/directions";
import { changeWalk, createShare, liveLink, sendView, setSignal, setWalk, TAB, useNow, useSignal, useWalk } from "@/components/walk/walk-store";
import { WalkMap } from "@/components/walk/WalkMap";
import type { WalkArea } from "@/components/walk/WalkMapInner";
import { apiFetch } from "@/lib/api-client";
import { CONCERN_META } from "@/lib/constants";
import { useT } from "@/lib/i18n/client";
import { nearestArea, type Pin } from "@/lib/pin";
import { readContacts, smsLink, whatsappLink } from "@/lib/sos";
import { alongRoute, applyAnswer, clock, showDistance, showTime, statusOf, suggestMinutes, viewOf, type Fix, type Walk, type WalkRoute } from "@/lib/walk";

const FRAME = "grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-4";
const PIN_NAME = "Pin on the map";

export default function WalkScreen({ areas }: { areas: WalkArea[] }) {
  const walk = useWalk();
  if (!walk) return <Plan areas={areas} />;
  return walk.ended ? <Done walk={walk} /> : <Active walk={walk} areas={areas} />;
}

/* ---- Before the walk ---- */

/** A place that was chosen. `place` is false for an area, whose name is translated. */
interface Spot extends Pin {
  name: string;
  place: boolean;
  area: string;
}
/** `fix` is set when the start is the phone's own location. */
type Start = Spot & { fix?: Fix };
const HERE = "My current location";

function Plan({ areas }: { areas: WalkArea[] }) {
  const t = useT();
  const [from, setFrom] = useState<Start | null>(null);
  const [dest, setDest] = useState<Spot | null>(null);
  /** What a tap on the map sets. */
  const [target, setTarget] = useState<"from" | "to">("to");
  /** Counts choices made outside the fields, so that half-typed text goes away. */
  const [taps, setTaps] = useState(0);
  const [route, setRoute] = useState<WalkRoute | null>(null);
  const [minutes, setMinutes] = useState(30);
  const [locating, setLocating] = useState(false);
  const [routing, setRouting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const toast = useToast();
  const now = useNow();
  // The newest choice always counts: an older search that ends later is ignored.
  const latest = useRef({ from: null as Start | null, dest: null as Spot | null, search: 0, route: 0 });

  async function plan() {
    const { from, dest } = latest.current;
    const mine = ++latest.current.route;
    setRoute(null);
    if (!from || !dest) return setRouting(false);
    setError(null);
    setRouting(true);
    const way = await findRoute(from, dest);
    if (mine !== latest.current.route) return;
    setRouting(false);
    if ("error" in way) return setError(way.error);
    setRoute(way.route);
    setMinutes(suggestMinutes(way.route.seconds));
  }

  function chooseFrom(next: Start | null) {
    latest.current.search++; // a search for the phone's location no longer matters
    latest.current.from = next;
    setLocating(false);
    setError(null);
    setFrom(next);
    void plan();
  }

  async function locate() {
    const mine = ++latest.current.search;
    setLocating(true);
    setError(null);
    const found = await findMe();
    if (mine !== latest.current.search) return;
    if ("fix" in found) return chooseFrom({ ...found.fix, fix: found.fix, name: HERE, place: true, area: nearestArea(areas, found.fix)?.slug ?? "" });
    setLocating(false);
    setTarget("from");
    setError(found.error);
  }

  function chooseDest(next: Spot | null) {
    latest.current.dest = next;
    setDest(next);
    setError(null);
    void plan();
    if (next && !latest.current.from && !locating) void locate();
  }

  function pickOnMap(p: Pin) {
    const near = nearestArea(areas, p);
    if (!near) return setError("Choose a place in or around Kochi.");
    const spot: Spot = { lat: p.lat, lng: p.lng, name: PIN_NAME, place: true, area: near.slug };
    setTaps((n) => n + 1);
    if (target === "to") return chooseDest(spot);
    chooseFrom(spot);
    if (!latest.current.dest) setTarget("to");
  }

  async function start(shared: boolean) {
    if (!dest || !route || !from || starting) return;
    setStarting(true);
    const at = Date.now();
    const near = areas.find((a) => a.slug === dest.area);
    const walk: Walk = {
      to: dest.name === PIN_NAME && near ? near.name : dest.name,
      dest: { lat: dest.lat, lng: dest.lng },
      route,
      startedAt: at,
      eta: at + minutes * 60_000,
      // A typed start is not where the phone is: followers wait for the real location.
      pos: from.fix ?? null,
      trail: from.fix ? [[from.lng, from.lat]] : [],
      offSince: null,
      okUntil: 0,
      question: null,
      // Starting right beside the destination: do not ask at once.
      askedArrive: false,
      sos: false,
      share: null,
      ended: null,
      owner: TAB,
    };
    const made = shared ? await createShare(walk) : null;
    if (made && "error" in made) toast(made.error, "error");
    if (made && "share" in made) {
      const mine = chosen ? null : await apiFetch<Accounts>("/api/me/contacts", { cache: "no-store" });
      const to = chosen ?? (mine?.ok ? mine.data.contacts.map((c) => c.id) : []);
      if (to.length) {
        const result = await sendWalkTo(to, `${made.share.id}.${made.share.key}`);
        if ("error" in result) toast(result.error, "error");
        else toast(`Your live link was sent to ${result.sent} trusted accounts.`);
      }
    }
    setSignal({ location: "ok", unsent: false });
    setWalk(made && "share" in made ? { ...walk, share: made.share } : walk);
    window.scrollTo({ top: 0 });
  }

  const risky = route ? areas.filter((a) => (a.level === "HIGH" || a.level === "CRITICAL") && alongRoute(a, route.points).off <= a.radius) : [];
  const byArea = (slug: string): Spot | null => {
    const a = areas.find((x) => x.slug === slug);
    return a ? { lat: a.lat, lng: a.lng, name: a.name, place: false, area: slug } : null;
  };
  const shownName = (s: Spot | null) => (s?.place ? (s.name === HERE || s.name === PIN_NAME ? t(s.name) : s.name) : null);
  const tab = "btn min-h-12 min-w-min flex-1";
  return (
    <div className={FRAME}>
      <WalkMap areas={areas} dest={dest} route={route?.points} straight={route?.straight} me={from} meLabel={from?.fix ? "Your location" : "Starting point"} onPick={pickOnMap} />
      <div className="min-w-0 space-y-3">
        <section aria-labelledby="walk-plan" className="card space-y-4 p-3 sm:p-4">
          <h2 id="walk-plan" className="card-title text-ink">
            Where are you walking to?
          </h2>
          <div onFocus={() => setTarget("to")}>
            <LocationField
              key={`to-${taps}`}
              id="walk-to"
              label="Destination"
              areas={areas}
              area={dest?.area ?? ""}
              place={shownName(dest)}
              onArea={(slug) => chooseDest(byArea(slug))}
              onPlace={(p) => chooseDest({ ...p, place: true })}
              onClear={() => chooseDest(null)}
            />
          </div>
          <div className="space-y-2">
            <div onFocus={() => setTarget("from")}>
              <LocationField
                key={`from-${taps}`}
                id="walk-from"
                label="Starting point"
                areas={areas}
                area={from?.area ?? ""}
                place={shownName(from)}
                onArea={(slug) => chooseFrom(byArea(slug))}
                onPlace={(p) => chooseFrom({ ...p, place: true })}
                onClear={() => chooseFrom(null)}
              />
            </div>
            {!from?.fix && (
              <button type="button" onClick={() => void locate()} disabled={locating} className="btn btn-secondary w-full">
                <LocateFixed aria-hidden className="size-5" /> {locating ? "Finding your location…" : "Use my current location"}
              </button>
            )}
          </div>
          <div role="group" aria-label="A tap on the map sets" className="space-y-1.5">
            <p className="text-sm text-muted">Or tap the map. A tap sets:</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" data-target="to" aria-pressed={target === "to"} onClick={() => setTarget("to")} className={`${tab} ${target === "to" ? "btn-primary" : "btn-secondary"}`}>
                Destination
              </button>
              <button type="button" data-target="from" aria-pressed={target === "from"} onClick={() => setTarget("from")} className={`${tab} ${target === "from" ? "btn-primary" : "btn-secondary"}`}>
                Starting point
              </button>
            </div>
          </div>

          <div role="status">{routing && <p className="font-semibold">Finding the walking route…</p>}</div>
          {error && (
            <div className="space-y-1">
              <p role="alert" className="field-error">
                {error}
              </p>
              {!from && <p className="text-base text-muted">You can also type your starting point, or tap it on the map.</p>}
            </div>
          )}
          {route && (
            <>
              <p className="tile tone-blue p-3 text-lg font-bold text-ink">{`${showDistance(route.metres)}, about ${Math.max(1, Math.round(route.seconds / 60))} minutes on foot`}</p>
              {route.straight && <p className="text-base text-muted">No street route was found. The line is straight, so you are only told when you are far from it.</p>}
              {risky.length > 0 && (
                <div className="tile tone-orange space-y-1 p-3 text-base text-ink">
                  <p className="flex items-center gap-2 font-bold">
                    <ShieldAlert aria-hidden className="tone-ink size-5 shrink-0" /> <span className="min-w-0">Your route passes areas with more reports</span>
                  </p>
                  <ul>
                    {risky.map((a) => (
                      <li key={a.slug}>
                        <span>{a.name}</span> · <span>{`Concern level: ${CONCERN_META[a.level].label}`}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div role="group" aria-labelledby="walk-timer" className="space-y-2">
                <p id="walk-timer" className="label mb-0">
                  Arrival timer
                </p>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setMinutes((m) => Math.max(5, m - 5))} disabled={minutes <= 5} aria-label="5 minutes less" className="btn btn-secondary size-14 shrink-0">
                    <Minus aria-hidden className="size-6" />
                  </button>
                  <p aria-live="polite" className="min-w-0 flex-1 text-center">
                    <span className="block font-display text-2xl leading-tight font-extrabold text-ink">{`${minutes} minutes`}</span>
                    <span className="block text-base text-muted">{`Arrive by ${showTime(now + minutes * 60_000)}`}</span>
                  </p>
                  <button type="button" onClick={() => setMinutes((m) => Math.min(360, m + 5))} disabled={minutes >= 360} aria-label="5 minutes more" className="btn btn-secondary size-14 shrink-0">
                    <Plus aria-hidden className="size-6" />
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <button type="button" onClick={() => void start(true)} disabled={starting} className="btn btn-primary min-h-14 w-full text-lg">
                  <Share2 aria-hidden className="size-5" /> Start and share my live location
                </button>
                <button type="button" onClick={() => void start(false)} disabled={starting} className="btn btn-secondary w-full">
                  Start without sharing
                </button>
                <p className="text-sm text-muted">Sharing makes a private link. Only people you send it to can follow you.</p>
              </div>
            </>
          )}
        </section>
        <section aria-labelledby="walk-people" id="contacts" className="card space-y-3 p-3 sm:p-4">
          <h2 id="walk-people" className="card-title text-ink">
            Trusted contacts
          </h2>
          <TrustedAccounts next="/walk" chosen={chosen} onChosen={setChosen} />
          <h3 className="font-semibold text-ink">Phone numbers for WhatsApp and SMS</h3>
          <PhoneContacts />
        </section>
        <section aria-labelledby="walk-how" className="card p-3 sm:p-4">
          <h2 id="walk-how" className="card-title text-ink">
            How it keeps you safe
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-base text-muted marker:text-brand">
            <li>You are asked if you are okay when you leave the route.</li>
            <li>You are asked if you arrived when the timer ends.</li>
            <li>If you do not answer within 60 seconds, your followers see a warning on the live page.</li>
            <li>Keep this page open and the screen on. With a locked phone your location stops updating.</li>
            <li>112 is never called automatically.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

/* ---- During the walk ---- */

const HEAD = {
  WALKING: ["On the way", "tone-fill tone-teal"],
  OFF_ROUTE: ["Away from the route", "tone-fill tone-orange"],
  LATE: ["Arrival time is up", "tone-fill tone-orange"],
  NO_ANSWER: ["No answer", "bg-[#d3121f] text-white"],
  SOS: ["Asked for help", "bg-[#d3121f] text-white"],
} as const;

function Active({ walk, areas }: { walk: Walk; areas: WalkArea[] }) {
  const now = useNow();
  const signal = useSignal();
  const status = statusOf(walk, now);
  const [title, fill] = HEAD[status as keyof typeof HEAD];
  const left = walk.pos ? alongRoute(walk.pos, walk.route.points).left : walk.route.metres;
  const old = walk.pos === null || now - walk.pos.time > 60_000;
  const [sure, setSure] = useState(false);
  const toast = useToast();
  async function safe() {
    if (await endSos()) changeWalk((w) => applyAnswer(w, "safe", Date.now()));
    else toast("No connection. Please try again.", "error");
  }
  const end = (how: "ARRIVED" | "STOPPED") => changeWalk((w) => ({ ...w, question: null, sos: false, ended: { how, at: Date.now(), told: false } }));

  return (
    <div className={FRAME} data-walk={status}>
      {/* First on phones too: the state and the time matter more than the map. */}
      <header className={`flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl p-3 sm:px-4 lg:col-span-2 ${fill}`}>
        <div className="min-w-0 flex-1 basis-40">
          <p className="text-base font-semibold">{title}</p>
          <h2 className="font-display text-xl leading-tight font-extrabold break-words">{`Walking to ${walk.to}`}</h2>
        </div>
        <div>
          <p className="flex items-center gap-2">
            <Timer aria-hidden className="size-7 shrink-0" />
            <span data-i18n="raw" data-timer className="font-display text-3xl leading-none font-extrabold tabular-nums">
              {clock(walk.eta - now)}
            </span>
          </p>
          <p className="text-base">{`Arrive by ${showTime(walk.eta)}`}</p>
        </div>
      </header>
      <WalkMap areas={areas} dest={walk.dest} route={walk.route.points} straight={walk.route.straight} trail={walk.trail} me={walk.pos} meLabel="Your location" follow />
      <div className="min-w-0 space-y-3">
        <section aria-label="Your walk" className="card">
          <div className="space-y-3 p-3 sm:p-4">
            <p className="text-lg font-bold text-ink">{`${showDistance(left)} left`}</p>
            {signal.location === "denied" ? (
              <p role="alert" className="field-error">
                {LOCATION_OFF}
              </p>
            ) : (
              (old || signal.location === "lost") && (
                <p role="alert" className="field-error">
                  Your location is not updating. Keep the screen on and check that Location is turned on.
                </p>
              )
            )}
            {walk.sos && (
              <button type="button" onClick={() => void safe()} className="btn btn-primary min-h-14 w-full">
                I am safe now
              </button>
            )}
            <button type="button" onClick={openSos} className="btn min-h-16 w-full bg-[#d3121f] font-display text-xl font-extrabold text-white hover:bg-[#a50d18]">
              <Siren aria-hidden className="size-7" /> Emergency SOS
            </button>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => end("ARRIVED")} className="btn btn-primary min-h-14 min-w-min flex-1">
                <Check aria-hidden className="size-5" /> I arrived safely
              </button>
              <button type="button" onClick={() => changeWalk((w) => applyAnswer(w, "longer", Date.now()))} className="btn btn-secondary min-h-14 min-w-min flex-1">
                <Plus aria-hidden className="size-5" /> Add 10 minutes
              </button>
            </div>
            <p className="flex items-start gap-2 text-sm text-muted">
              <BatteryWarning aria-hidden className="mt-0.5 size-5 shrink-0" />
              <span>Keep this page open and the screen on. With a locked phone your location stops updating.</span>
            </p>
          </div>
        </section>

        <Followers walk={walk} unsent={signal.unsent} />

        {sure ? (
          <section aria-label="Stop the walk" className="card space-y-2 p-3">
            <p className="font-semibold text-ink">Stop before you arrive? Your timer and sharing end.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => end("STOPPED")} className="btn btn-danger min-w-min flex-1">
                Stop the walk
              </button>
              <button type="button" onClick={() => setSure(false)} className="btn btn-secondary min-w-min flex-1">
                Keep walking
              </button>
            </div>
          </section>
        ) : (
          <button type="button" onClick={() => setSure(true)} className="btn btn-secondary w-full">
            Stop the walk
          </button>
        )}
        {!walk.route.straight && <p className="text-sm text-muted">Walking routes: FOSSGIS, on OpenStreetMap data.</p>}
      </div>
    </div>
  );
}

function Followers({ walk, unsent }: { walk: Walk; unsent: boolean }) {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<string[]>([]);
  const link = liveLink(walk);
  const contacts = readContacts();

  async function share() {
    setBusy(true);
    const made = await createShare(walk);
    setBusy(false);
    if ("error" in made) toast(made.error, "error");
    else changeWalk((w) => ({ ...w, share: made.share }));
  }

  async function stop() {
    if (!walk.share) return;
    setBusy(true);
    const { id } = walk.share;
    // Followers get a last note without any location.
    const at = Date.now();
    const result = await sendView(walk.share, viewOf({ ...walk, ended: { how: "STOPPED", at, told: false } }, at), true).catch(() => "failed" as const);
    setBusy(false);
    if (result === "failed") return toast("Sharing could not be stopped. Check your connection and try again.", "error");
    changeWalk((w) => (w.share?.id === id ? { ...w, share: null } : w));
    toast("Sharing is off. The link shows no location any more.");
  }

  if (!link) {
    return (
      <section aria-labelledby="walk-share" className="card space-y-2 p-3 sm:p-4">
        <h2 id="walk-share" className="card-title text-ink">
          Nobody is following you
        </h2>
        <button type="button" onClick={() => void share()} disabled={busy} className="btn btn-primary w-full">
          <Share2 aria-hidden className="size-5" /> Share my live location
        </button>
      </section>
    );
  }

  const message = [t(`I am walking to ${walk.to}. Follow me live:`), link, t(`Arrive by ${showTime(walk.eta)}`)].join("\n");
  return (
    <section aria-labelledby="walk-share" className="card space-y-3 p-3 sm:p-4">
      <div>
        <h2 id="walk-share" className="card-title text-ink">
          Send your live link
        </h2>
        <p className="text-base text-muted">Only people you send it to can see it.</p>
      </div>
      {unsent && (
        <p role="alert" className="field-error">
          No connection. Your followers do not see your newest location.
        </p>
      )}
      <SendToAccounts link={walk.share ? `${walk.share.id}.${walk.share.key}` : ""} />
      {contacts.length > 0 && (
        <ul className="space-y-2">
          {contacts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-2xl p-2 pl-3 ring-1 ring-edge-strong">
              <span data-i18n="raw" className="min-w-24 flex-1 truncate text-lg font-bold">
                {c.name}
              </span>
              <a href={whatsappLink(message, c.phone)} target="_blank" rel="noopener noreferrer" onClick={() => setOpened((o) => [...o, c.id])} className="btn bg-[#0b7a4b] text-white hover:bg-[#075c38]">
                {opened.includes(c.id) ? <Check aria-hidden className="size-[18px]" /> : <Send aria-hidden className="size-[18px]" />} <span data-i18n="raw">WhatsApp</span>
              </a>
              <a href={smsLink(message, c.phone)} className="btn btn-secondary">
                <span data-i18n="raw">SMS</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer" className={`btn w-full ${contacts.length ? "btn-secondary" : "bg-[#0b7a4b] text-white hover:bg-[#075c38]"}`}>
        <Send aria-hidden className="size-[18px]" /> Choose people in WhatsApp
      </a>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-link={link}
          onClick={() =>
            void navigator.clipboard.writeText(link).then(
              () => toast("Link copied."),
              () => toast("The link could not be copied.", "error"),
            )
          }
          className="btn btn-secondary min-w-min flex-1"
        >
          <Copy aria-hidden className="size-[18px]" /> Copy link
        </button>
        <button type="button" onClick={() => void stop()} disabled={busy} className="btn btn-secondary min-w-min flex-1">
          Stop sharing
        </button>
      </div>
      {contacts.length === 0 && <p className="text-sm text-muted">Add phone numbers in your account to send this with one tap.</p>}
    </section>
  );
}

/** The live link straight to the trusted CrimeWatch accounts. */
function SendToAccounts({ link }: { link: string }) {
  const { accounts } = useAccounts();
  const toast = useToast();
  const [state, setState] = useState<"ready" | "busy" | "sent">("ready");
  if (!accounts || typeof accounts === "string" || accounts.contacts.length === 0) return null;
  const { contacts } = accounts;

  async function send() {
    setState("busy");
    const result = await sendWalkTo(contacts.map((c) => c.id), link);
    setState("error" in result ? "ready" : "sent");
    if ("error" in result) toast(result.error, "error");
    else toast(`Your live link was sent to ${result.sent} trusted accounts.`);
  }

  return (
    <div data-send-accounts className="space-y-2 rounded-2xl p-3 ring-1 ring-edge-strong">
      <p data-i18n="raw" className="text-lg font-bold break-words">
        {contacts.map((c) => c.label).join(", ")}
      </p>
      <button type="button" onClick={() => void send()} disabled={state === "busy"} className="btn btn-primary w-full">
        {state === "sent" ? <Check aria-hidden className="size-[18px]" /> : <Send aria-hidden className="size-[18px]" />} {state === "sent" ? "Send again" : "Send to my trusted accounts"}
      </button>
    </div>
  );
}

/* ---- After the walk ---- */

function Done({ walk }: { walk: Walk }) {
  const signal = useSignal();
  const ended = walk.ended!;
  return (
    <section aria-label="Your walk" data-walk={ended.how} className="card mx-auto max-w-xl space-y-4 p-4 text-center">
      <span className="tone-fill tone-teal mx-auto grid size-16 place-items-center rounded-full">
        {ended.how === "ARRIVED" ? <Check aria-hidden className="size-9" /> : <Footprints aria-hidden className="size-8" />}
      </span>
      <h2 className="font-display text-2xl leading-tight font-extrabold text-ink">{ended.how === "ARRIVED" ? "You arrived safely" : "The walk was stopped"}</h2>
      {walk.share && (
        <p role="status" className="text-base text-muted">
          {ended.told ? "Your followers were told. They no longer see your location." : signal.unsent ? "No connection. Your followers were not told yet." : "Telling your followers…"}
        </p>
      )}
      {(ended.told || signal.unsent) && (
        <button type="button" onClick={() => setWalk(null)} className="btn btn-primary w-full">
          Plan another walk
        </button>
      )}
    </section>
  );
}
