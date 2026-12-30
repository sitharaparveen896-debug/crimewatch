"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Footprints, Siren } from "lucide-react";
import { playChime } from "@/components/nearby/chime";
import { openSos, SOS_USED } from "@/components/sos/open";
import { findRoute, toFix } from "@/components/walk/directions";
import { changeWalk, getWalk, sendView, setSignal, TAB, useNow, useWalk } from "@/components/walk/walk-store";
import { ANSWER_MS, applyAnswer, applyFix, applyTick, clock, statusOf, viewOf, type Answer, type Question, type Walk } from "@/lib/walk";

const SEND_MS = 15_000;
/** A person who stands still gets no new location by itself, so it is asked for. */
const ASK_MS = 25_000;
const REPEAT_MS = 20_000;
/** After this long the sound stops; the question stays. */
const SOUND_MS = 5 * 60_000;
const SOUND = { route: "HIGH", late: "CRITICAL", arrive: "LOW" } as const;

/** Follows the phone, watches the route and the timer, tells the followers and asks the questions. */
export default function WalkEngine() {
  const walk = useWalk();
  const active = walk !== null && walk.owner === TAB;
  const running = active && !walk.ended;

  // The tab on the screen takes over. Only one tab follows the phone.
  useEffect(() => {
    const claim = () => {
      if (document.visibilityState === "visible") changeWalk((w) => (w.owner === TAB ? w : { ...w, owner: TAB }));
    };
    claim();
    document.addEventListener("visibilitychange", claim);
    window.addEventListener("focus", claim);
    const used = () => changeWalk((w) => (w.ended || w.sos ? w : { ...w, sos: true }));
    window.addEventListener(SOS_USED, used);
    return () => {
      document.removeEventListener("visibilitychange", claim);
      window.removeEventListener("focus", claim);
      window.removeEventListener(SOS_USED, used);
    };
  }, []);

  // Location, and a screen that stays on: a locked phone stops both.
  useEffect(() => {
    if (!running || !("geolocation" in navigator)) return;
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        setSignal({ location: "ok" });
        changeWalk((w) => applyFix(w, toFix(p), Date.now()));
      },
      (e) => setSignal({ location: e.code === e.PERMISSION_DENIED ? "denied" : "lost" }),
      { enableHighAccuracy: true, timeout: 30_000, maximumAge: 0 },
    );
    let lock: WakeLockSentinel | null = null;
    let here = true;
    const stayOn = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (here) lock = next;
        else void next.release();
      } catch {
        /* not supported, or the battery is low */
      }
    };
    void stayOn();
    document.addEventListener("visibilitychange", stayOn);
    return () => {
      here = false;
      navigator.geolocation.clearWatch(watch);
      document.removeEventListener("visibilitychange", stayOn);
      void lock?.release().catch(() => {});
    };
  }, [running]);

  // The timer, the sounds and the followers.
  useEffect(() => {
    if (!active) return;
    let busy = false;
    let sentAt = 0;
    let sentState = "";
    let rangAt = 0;
    let rangFor = 0;
    let askedAt = 0;

    async function tellFollowers(w: Walk, now: number) {
      if (busy) return;
      if (!w.share) {
        if (w.ended && !w.ended.told) changeWalk((x) => (x.ended ? { ...x, ended: { ...x.ended, told: true } } : x));
        return;
      }
      if (w.ended?.told) return;
      const state = `${w.share.id} ${statusOf(w, now)} ${w.eta} ${w.route.metres}`;
      if (now - sentAt < (state === sentState ? SEND_MS : 1500)) return;
      busy = true;
      sentAt = now;
      const { id } = w.share;
      const result = await sendView(w.share, viewOf(w, now), w.ended !== null).catch(() => "failed" as const);
      busy = false;
      setSignal({ unsent: result === "failed" });
      if (result === "failed") return;
      sentState = state;
      if (w.ended) changeWalk((x) => (x.ended ? { ...x, ended: { ...x.ended, told: true } } : x));
      else if (result === "gone") changeWalk((x) => (x.share?.id === id ? { ...x, share: null } : x));
    }

    function ring(q: Question | null, now: number) {
      if (!q) return;
      const again = q.why !== "arrive" && now - rangAt >= REPEAT_MS && now - q.at < SOUND_MS;
      if (rangFor === q.at && !again) return;
      rangFor = q.at;
      rangAt = now;
      playChime(SOUND[q.why]);
      navigator.vibrate?.(q.why === "arrive" ? [80] : [300, 100, 300, 100, 300]);
    }

    function tick() {
      const now = Date.now();
      changeWalk((w) => applyTick(w, now));
      const w = getWalk();
      if (!w) return;
      if (!w.ended) ring(w.question, now);
      if (!w.ended && now - (w.pos?.time ?? 0) > ASK_MS && now - askedAt > ASK_MS && "geolocation" in navigator) {
        askedAt = now;
        navigator.geolocation.getCurrentPosition(
          (p) => {
            setSignal({ location: "ok" });
            changeWalk((x) => applyFix(x, toFix(p), Date.now()));
          },
          () => {}, // the watch above reports problems
          { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
        );
      }
      void tellFollowers(w, now);
    }
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [active]);

  if (!walk || walk.ended) return null;
  return (
    <>
      {walk.question && <QuestionCard key={walk.question.at} walk={walk} question={walk.question} />}
      <Suspense fallback={null}>
        <WalkBar walk={walk} />
      </Suspense>
    </>
  );
}

const TEXT = {
  route: ["You have left the route", "Are you okay?"],
  late: ["Your arrival time is up", "Have you arrived safely?"],
  arrive: ["You are near your destination", "Have you arrived safely?"],
} as const;

const finish = (w: Walk): Walk => ({ ...w, question: null, sos: false, ended: { how: "ARRIVED", at: Date.now(), told: false } });

/** Not a modal window: the SOS screen must always be able to open above it. */
function QuestionCard({ walk, question }: { walk: Walk; question: Question }) {
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [title, ask] = TEXT[question.why];
  const answer = (a: Answer) => changeWalk((w) => applyAnswer(w, a, Date.now()));
  const left = Math.ceil((question.at + ANSWER_MS - now) / 1000);

  async function reroute() {
    if (!walk.pos || busy) return;
    setBusy(true);
    const found = await findRoute(walk.pos, walk.dest);
    setBusy(false);
    if ("route" in found) changeWalk((w) => ({ ...applyAnswer(w, "okay", Date.now()), route: found.route, offSince: null, okUntil: 0 }));
    else answer("okay");
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[1095] flex justify-center px-2">
      <section role="alertdialog" aria-labelledby="walk-q" aria-describedby="walk-a" data-why={question.why} className={`pointer-events-auto w-full max-w-md overflow-hidden rounded-2xl bg-surface shadow-xl ring-4 ${question.why === "arrive" ? "ring-[#007a6c]" : "ring-[#d3121f]"}`}>
        <div className={`p-3 text-white ${question.why === "arrive" ? "tone-fill tone-teal" : "bg-[#d3121f]"}`}>
          <h2 id="walk-q" className="font-display text-xl leading-tight font-extrabold">
            {title}
          </h2>
          <p id="walk-a" className="text-lg leading-snug font-semibold">
            {ask}
          </p>
        </div>
        <div className="space-y-2 p-3">
          {question.why !== "arrive" && walk.share && (
            <p className="text-base text-ink">{left > 0 ? `If you do not answer, your followers are warned in ${left} seconds.` : "Your followers see that you did not answer."}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {question.why === "route" ? (
              <>
                <button type="button" onClick={() => answer("okay")} className="btn btn-primary min-h-14 min-w-min flex-1">
                  I am okay
                </button>
                <button type="button" onClick={() => void reroute()} disabled={!walk.pos || busy} className="btn btn-secondary min-h-14 min-w-min flex-1">
                  New route from here
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => changeWalk(finish)} className="btn btn-primary min-h-14 min-w-min flex-1">
                  I arrived safely
                </button>
                <button type="button" onClick={() => answer(question.why === "late" ? "longer" : "not-yet")} className="btn btn-secondary min-h-14 min-w-min flex-1">
                  {question.why === "late" ? "Add 10 minutes" : "Not yet"}
                </button>
              </>
            )}
          </div>
          {question.why !== "arrive" && (
            <button type="button" onClick={openSos} className="btn min-h-14 w-full bg-[#d3121f] text-lg text-white hover:bg-[#a50d18]">
              <Siren aria-hidden className="size-6" /> Emergency SOS
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

/** Way back to the walk from other pages. */
function WalkBar({ walk }: { walk: Walk }) {
  const now = useNow();
  if (usePathname().startsWith("/walk")) return null;
  return (
    <Link href="/walk" className="walk-bar tone-fill tone-teal fixed right-[5.75rem] bottom-[calc(6.25rem+env(safe-area-inset-bottom))] left-2 z-[990] flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 shadow-lg ring-2 ring-white sm:right-auto sm:max-w-sm lg:bottom-5 lg:left-5">
      <Footprints aria-hidden className="size-6 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base leading-tight font-bold">{`Walking to ${walk.to}`}</span>
        <span data-i18n="raw" className="block text-base leading-tight tabular-nums">
          {clock(walk.eta - now)}
        </span>
      </span>
    </Link>
  );
}
