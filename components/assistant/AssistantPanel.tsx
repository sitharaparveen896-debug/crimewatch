"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertTriangle, Ban, Check, LocateFixed, Phone, RotateCcw, Send, X } from "lucide-react";
import { ConcernBadge } from "@/components/map/ConcernBadge";
import type { OpenDetail } from "@/components/assistant/open";
import { apiFetch } from "@/lib/api-client";
import { questionOf } from "@/lib/assistant/topics";
import { CALLS, LINKS, MAX_HISTORY, MAX_QUESTION, type AreaFacts, type AssistantReply } from "@/lib/assistant/types";
import { useLocale } from "@/lib/i18n/client";
import { nearestArea } from "@/lib/pin";

interface Area {
  slug: string;
  name: string;
  lat: number;
  lng: number;
}
interface Turn {
  id: number;
  question: string;
  /** Typed by the visitor, so it is never translated. */
  typed: boolean;
  reply: AssistantReply | null;
  error: string | null;
}

const AREA_QUESTION = questionOf("area")!;
const STARTERS = ["area", "night", "followed", "fraud", "stolen", "numbers"].flatMap((id) => questionOf(id) ?? []);
const PHONE = "(max-width: 1023px)";

export default function AssistantPanel({ open, start, onStarted, onClose }: { open: boolean; start: OpenDetail | null; onStarted: () => void; onClose: (refocus?: boolean) => void }) {
  const lang = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const nextId = useRef(1);
  const busy = useRef(false);
  const titleId = useId();
  const [areas, setAreas] = useState<Area[]>([]);
  const [area, setArea] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  // Full screen and modal on phones, a window beside the page on larger screens.
  useEffect(() => {
    const el = dialog.current;
    if (!open || !el) return;
    const phone = window.matchMedia(PHONE).matches;
    const scroll = document.documentElement.style.overflow;
    if (phone) {
      el.showModal();
      document.documentElement.style.overflow = "hidden";
    } else {
      el.show();
      field.current?.focus();
    }
    // The keyboard covers the lower part of the screen: keep the text field above it.
    const view = window.visualViewport;
    const fit = () => {
      if (!phone || !view) return;
      el.style.height = `${view.height}px`;
      el.style.top = `${view.offsetTop}px`;
    };
    fit();
    view?.addEventListener("resize", fit);
    view?.addEventListener("scroll", fit);
    return () => {
      view?.removeEventListener("resize", fit);
      view?.removeEventListener("scroll", fit);
      el.style.height = el.style.top = "";
      document.documentElement.style.overflow = scroll;
      el.close();
    };
  }, [open]);

  useEffect(() => {
    if (!open || areas.length) return;
    let here = true;
    void apiFetch<{ areas: Area[] }>("/api/areas").then((r) => {
      if (here && r.ok) setAreas(r.data.areas.map(({ slug, name, lat, lng }) => ({ slug, name, lat, lng })));
    });
    return () => {
      here = false;
    };
  }, [open, areas.length]);

  const ask = useCallback(
    async (question: string, typed: boolean, where: string) => {
      const q = question.trim();
      if (!q || busy.current) return;
      busy.current = true;
      setNote(null);
      const id = nextId.current++;
      const history = turns.filter((t) => t.reply).slice(-MAX_HISTORY).map((t) => ({ question: t.question, answer: t.reply!.intro.slice(0, 800) }));
      setTurns((all) => [...all, { id, question: q, typed, reply: null, error: null }]);
      requestAnimationFrame(() => log.current?.querySelector("[data-turn]:last-child")?.scrollIntoView({ block: "start" }));
      const res = await apiFetch<AssistantReply>("/api/assistant", { method: "POST", json: { question: q, area: where, lang, history } });
      busy.current = false;
      setTurns((all) => all.map((t) => (t.id === id ? { ...t, reply: res.ok ? res.data : null, error: res.ok ? null : (res.error.fieldErrors?.question ?? res.error.error) } : t)));
      if (res.ok && res.data.namedArea) setArea(res.data.namedArea);
      requestAnimationFrame(() => log.current?.querySelector("[data-turn]:last-child")?.scrollIntoView({ block: "start" }));
    },
    [lang, turns],
  );

  // Opened from an area page: that area is chosen and its question asked.
  useEffect(() => {
    if (!open || !start) return;
    const t = setTimeout(() => {
      onStarted();
      setArea(start.area);
      void ask(AREA_QUESTION, false, start.area);
    }, 0);
    return () => clearTimeout(t);
  }, [open, start, onStarted, ask]);

  function choose(slug: string, thenAsk: boolean) {
    setArea(slug);
    setNote(null);
    if (slug && thenAsk) void ask(AREA_QUESTION, false, slug);
  }

  function locate(thenAsk: boolean) {
    if (!("geolocation" in navigator)) return setNote("This browser cannot share a location. Choose an area instead.");
    setLocating(true);
    setNote(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        const near = nearestArea(areas, { lat: p.coords.latitude, lng: p.coords.longitude });
        if (near) choose(near.slug, thenAsk);
        else setNote("You seem to be outside Kochi. Choose an area instead.");
      },
      (e) => {
        setLocating(false);
        setNote(e.code === e.PERMISSION_DENIED ? "Your location is off for this site. Choose an area instead." : "Your location could not be found. Choose an area instead.");
      },
      { timeout: 9000, maximumAge: 120_000 },
    );
  }

  function send(e?: FormEvent) {
    e?.preventDefault();
    if (!text.trim() || busy.current) return;
    void ask(text, true, area);
    setText("");
  }

  const waiting = turns.some((t) => !t.reply && !t.error);
  /** Links lead to another page: on phones the chat would cover it. */
  const follow = () => window.matchMedia(PHONE).matches && onClose(false);

  const picker = (thenAsk: boolean) => (
    <div className="flex gap-2">
      <select value={area} onChange={(e) => choose(e.target.value, thenAsk)} aria-label="Area" className="input min-w-0 flex-1">
        <option value="">Choose an area</option>
        {areas.map((a) => (
          <option key={a.slug} value={a.slug}>
            {a.name}
          </option>
        ))}
      </select>
      <button type="button" onClick={() => locate(thenAsk)} disabled={locating || !areas.length} aria-label="Use my location" className="btn btn-secondary size-11 shrink-0 p-0">
        <LocateFixed aria-hidden className={`size-5 ${locating ? "animate-pulse" : ""}`} />
      </button>
    </div>
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
        }
      }}
      className="assistant fixed inset-x-0 top-0 bottom-auto z-[1080] m-0 h-dvh max-h-none w-full max-w-none flex-col overflow-hidden bg-surface p-0 text-ink open:flex lg:top-auto lg:right-5 lg:bottom-5 lg:left-auto lg:h-[min(44rem,calc(100dvh-7rem))] lg:w-[26rem] lg:rounded-3xl lg:shadow-2xl lg:ring-1 lg:ring-edge-strong"
    >
      <header className="tone-fill tone-teal shrink-0 space-y-2 px-3 pt-3 pb-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-display text-xl leading-tight font-extrabold">
              Safety assistant
            </h2>
            <p className="text-sm leading-snug">Not the police. In an emergency, call 112.</p>
          </div>
          {turns.length > 0 && (
            <button type="button" onClick={() => setTurns([])} disabled={waiting} aria-label="Start a new chat" className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/15 hover:bg-white/25">
              <RotateCcw aria-hidden className="size-5" />
            </button>
          )}
          <button type="button" onClick={() => onClose()} aria-label="Close the safety assistant" className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[#00594f] hover:bg-[#bfeee4]">
            <X aria-hidden className="size-6" />
          </button>
        </div>
        <div className="text-ink">{picker(false)}</div>
      </header>
      {note && (
        <p role="status" className="shrink-0 bg-[#ffe9b8] px-3 py-2 text-sm font-semibold text-ink">
          {note}
        </p>
      )}

      <div ref={log} role="log" aria-live="polite" aria-busy={waiting} className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-3">
        {turns.length === 0 ? (
          <div className="space-y-3">
            <p className="text-base text-ink">Ask me anything about staying safe in Kochi. Choose your area above for advice about that place.</p>
            <Questions items={STARTERS} onAsk={(q) => void ask(q, false, area)} />
          </div>
        ) : (
          turns.map((t, i) => (
            <div key={t.id} data-turn className="scroll-mt-3 space-y-3">
              <p data-i18n={t.typed ? "raw" : undefined} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-base break-words whitespace-pre-line text-white">
                {t.question}
              </p>
              {t.error ? (
                <div className="space-y-2 rounded-2xl bg-danger/10 p-3">
                  <p role="alert" className="font-semibold text-ink">
                    {t.error}
                  </p>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setTurns((all) => all.filter((x) => x.id !== t.id));
                      void ask(t.question, t.typed, area);
                    }}
                  >
                    Try again
                  </button>
                </div>
              ) : t.reply ? (
                <Answer reply={t.reply} onLink={follow}>
                  {t.reply.askArea && i === turns.length - 1 && picker(true)}
                  {i === turns.length - 1 && <Questions items={t.reply.followups} raw={t.reply.source === "CLAUDE"} onAsk={(q) => void ask(q, t.reply!.source === "CLAUDE", area)} />}
                </Answer>
              ) : (
                <p className="flex items-center gap-2 text-base text-muted">
                  <span aria-hidden className="assistant-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                  Looking for an answer
                </p>
              )}
            </div>
          ))
        )}
      </div>

      <form onSubmit={send} className="shrink-0 border-t border-edge p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="flex items-end gap-2">
          <textarea
            ref={field}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            maxLength={MAX_QUESTION}
            enterKeyHint="send"
            aria-label="Your question"
            placeholder="Type your question"
            className="input field-sizing-content max-h-32 min-w-0 flex-1 resize-none"
          />
          <button type="submit" disabled={waiting || !text.trim()} aria-label="Send" className="btn btn-primary size-11 shrink-0 p-0">
            <Send aria-hidden className="size-5" />
          </button>
        </div>
        <p className="mt-1.5 text-xs text-muted">Do not write names or phone numbers. We do not save this chat.</p>
      </form>
    </dialog>
  );
}

function Questions({ items, raw, onAsk }: { items: string[]; raw?: boolean; onAsk: (q: string) => void }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-2">
      {items.map((q) => (
        <li key={q}>
          <button type="button" data-i18n={raw ? "raw" : undefined} onClick={() => onAsk(q)} className="tone-teal tile tone-ink min-h-11 w-full rounded-xl px-3 py-2 text-left text-base leading-snug font-semibold">
            {q}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Answer({ reply, onLink, children }: { reply: AssistantReply; onLink: () => void; children: React.ReactNode }) {
  // Claude already writes in the visitor's language; prepared texts are translated here.
  const raw = reply.source === "CLAUDE" ? "raw" : undefined;
  const calls = (
    <ul className="grid gap-2">
      {reply.calls.map((k) => (
        <li key={k}>
          <a href={`tel:${CALLS[k].number}`} className={`btn w-full justify-between text-left ${reply.urgent ? "btn-danger" : "btn-secondary"}`}>
            <span className="flex min-w-0 items-center gap-2">
              <Phone aria-hidden className="size-[18px] shrink-0" />
              <span>{CALLS[k].label}</span>
            </span>
            <span className="text-lg font-extrabold tabular-nums">{CALLS[k].number}</span>
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-3">
      <p data-i18n={raw} className="text-base font-semibold break-words text-ink">
        {reply.intro}
      </p>
      {reply.urgent && calls}
      {reply.area && <AreaCard area={reply.area} onLink={onLink} />}
      <Points title="Be aware of" items={reply.risks} raw={raw} Icon={AlertTriangle} tone="tone-orange" />
      <Points title="What to do" items={reply.steps} raw={raw} Icon={Check} tone="tone-teal" />
      <Points title="What to avoid" items={reply.avoid} raw={raw} Icon={Ban} tone="tone-pink" />
      {!reply.urgent && reply.calls.length > 0 && calls}
      {reply.links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {reply.links.map((k) => (
            <Link key={k} href={LINKS[k].href} onClick={onLink} className="btn tone-fill tone-blue">
              {LINKS[k].label}
            </Link>
          ))}
        </div>
      )}
      <p className="text-xs text-muted">{raw ? "Written by AI, which can make mistakes. Check important details." : "Prepared safety advice and reviewed community reports, not official police data."}</p>
      {children}
    </div>
  );
}

function Points({ title, items, raw, Icon, tone }: { title: string; items: string[]; raw?: "raw"; Icon: typeof Check; tone: string }) {
  if (!items.length) return null;
  return (
    <section className={`${tone} tile rounded-2xl p-3`}>
      <h3 className="tone-ink text-base font-bold">{title}</h3>
      <ul className="mt-1.5 space-y-2">
        {items.map((x) => (
          <li key={x} className="flex gap-2 text-base leading-snug text-ink">
            <Icon aria-hidden className="tone-ink mt-0.5 size-[18px] shrink-0" strokeWidth={2.5} />
            <span data-i18n={raw} className="min-w-0 break-words">
              {x}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AreaCard({ area, onLink }: { area: AreaFacts; onLink: () => void }) {
  return (
    <section className="space-y-2 rounded-2xl p-3 ring-1 ring-edge-strong">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg leading-tight font-bold text-ink">{area.name}</h3>
        <ConcernBadge level={area.level} size="md" />
      </div>
      <p className="text-base text-ink">{`${area.count} reviewed report${area.count === 1 ? "" : "s"} in the last ${area.windowDays} days`}</p>
      {area.demo && <p className="text-sm text-muted">includes demo posts</p>}
      {area.alerts.slice(0, 2).map((a) => (
        <p key={a} className="font-semibold text-ink">{`Safety alert: ${a}`}</p>
      ))}
      <Link href={`/areas/${area.slug}`} onClick={onLink} className="btn btn-secondary w-full">
        See posts and safety advice
      </Link>
    </section>
  );
}
