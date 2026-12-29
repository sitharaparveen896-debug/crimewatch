"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { LocateFixed, MapPin, PlusCircle, RotateCw, Volume2, VolumeX, X } from "lucide-react";
import type { MapPin as ReportPin } from "@/lib/queries/areas";
import type { PostCard } from "@/lib/queries/feed";
import type { MapArea } from "@/components/map/SafetyMapInner";
import { CONCERN_META, type ConcernLevel } from "@/lib/constants";
import { apiFetch } from "@/lib/api-client";
import { relativeTime } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { distanceKm, nearestArea, type Pin } from "@/lib/pin";
import { RadarCanvas, TURN, type Blip } from "@/components/scan/RadarCanvas";
import type { RadarSound } from "@/components/scan/radar-sound";

interface AreaResult {
  area: { slug: string; name: string; level: ConcernLevel; count: number; categoryCounts: { slug: string; name: string; colour: string; count: number }[] };
  alerts: { id: string; title: string; body: string }[];
  safetyInstructions: { slug: string; category: string; tip: string }[];
}
interface Result extends AreaResult {
  posts: Pick<PostCard, "id" | "title" | "category" | "publishedAt" | "isDemo">[];
}
type Phase = "locating" | "pick" | "scan" | "done" | "failed";

const RANGES = [4, 6, 8, 12];
const REDUCED = "(prefers-reduced-motion: reduce)";
const watchMotion = (cb: () => void) => {
  const m = window.matchMedia(REDUCED);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

function bearing(from: Pin, to: Pin) {
  const x = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
  return (Math.atan2(x, to.lat - from.lat) + Math.PI * 2) % (Math.PI * 2);
}

async function load(slug: string, days: number): Promise<Result | null> {
  const [area, feed] = await Promise.all([
    apiFetch<AreaResult>(`/api/areas/${slug}?window=${days}`),
    apiFetch<{ posts: Result["posts"] }>(`/api/reports?area=${slug}&range=${days}`),
  ]);
  return area.ok && feed.ok ? { ...area.data, posts: feed.data.posts } : null;
}

/**
 * Full-screen radar over the reviewed reports around a place. The visitor's
 * location is only used here in the browser: the server is asked for an area by name.
 */
export default function ScanScreen({ areas, pins, days, sound, muted, onMute, onClose }: { areas: MapArea[]; pins: ReportPin[]; days: number; sound: RadarSound | null; muted: boolean; onMute: (muted: boolean) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [phase, setPhase] = useState<Phase>("locating");
  const [note, setNote] = useState("");
  const [target, setTarget] = useState<{ area: MapArea; centre: Pin; own: boolean } | null>(null);
  const [run, setRun] = useState(0);
  const [found, setFound] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const latest = useRef(0);
  const still = useSyncExternalStore(watchMotion, () => window.matchMedia(REDUCED).matches, () => false);
  const t = useT();

  const scan = useCallback(
    async (area: MapArea, centre: Pin, own: boolean) => {
      const mine = ++latest.current;
      setTarget({ area, centre, own });
      setResult(null);
      setFound(0);
      setRun(mine);
      setPhase("scan");
      sound?.hum(true);
      const calm = window.matchMedia(REDUCED).matches;
      const [data] = await Promise.all([load(area.slug, days), new Promise((r) => setTimeout(r, calm ? 900 : TURN * 2000))]);
      if (mine !== latest.current) return; // closed, or another area was chosen
      sound?.hum(false);
      if (!data) return setPhase("failed");
      setResult(data);
      setPhase("done");
      sound?.done(data.area.level);
      if (!calm) navigator.vibrate?.(data.area.level === "HIGH" || data.area.level === "CRITICAL" ? [90, 70, 90] : 60);
    },
    [days, sound],
  );

  const locate = useCallback(() => {
    const mine = ++latest.current;
    const choose = (text: string) => {
      if (mine !== latest.current) return;
      setNote(text);
      setPhase("pick");
    };
    if (!("geolocation" in navigator)) return choose("This browser cannot share a location. Choose an area instead.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (mine !== latest.current) return;
        const here = { lat: p.coords.latitude, lng: p.coords.longitude };
        const area = nearestArea(areas, here);
        if (area) void scan(area, here, true);
        else choose("You seem to be outside Kochi. Choose an area instead.");
      },
      (e) => choose(e.code === e.PERMISSION_DENIED ? "Your location is off for this site. Choose an area instead." : "Your location could not be found. Choose an area instead."),
      { timeout: 9000, maximumAge: 120_000 },
    );
  }, [areas, scan]);

  useEffect(() => {
    const el = dialog.current;
    const counter = latest;
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    el?.showModal();
    const start = setTimeout(locate, 0);
    return () => {
      clearTimeout(start);
      counter.current++; // whatever is still loading is ignored
      document.documentElement.style.overflow = scroll;
      el?.close();
    };
  }, [locate]);

  const { blips, range, nearby } = useMemo(() => {
    if (!target) return { blips: [] as Blip[], range: RANGES[1], nearby: [] as (MapArea & { km: number })[] };
    const from = target.centre;
    const near = areas.filter((a) => a.count > 0).map((a) => ({ ...a, km: distanceKm(from, a) }));
    const range = RANGES.find((r) => near.filter((a) => a.km <= r).length >= 4) ?? RANGES[RANGES.length - 1];
    const inside = near.filter((a) => a.km <= range);
    const spots = pins.map((p) => ({ ...p, km: distanceKm(from, p) })).filter((p) => p.km <= range);
    return {
      range,
      nearby: inside.filter((a) => a.slug !== target.area.slug).sort((a, b) => a.km - b.km).slice(0, 3),
      blips: [
        ...spots.map((p): Blip => ({ id: p.id, km: p.km, bearing: bearing(from, p), colour: p.colour })),
        ...inside.sort((a, b) => b.count - a.count).map((a): Blip => ({ id: a.slug, km: a.km, bearing: bearing(from, a), colour: CONCERN_META[a.level].colour, label: `${t(a.name)} (${a.count})` })),
      ],
    };
  }, [areas, pins, target, t]);

  const level = result?.area.level;
  const accent = level ? CONCERN_META[level].colour : "#2ff5be";
  const mode = phase === "scan" ? "scan" : phase === "done" ? "done" : "idle";

  return (
    <dialog
      ref={dialog}
      aria-label="Area scan"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={(e) => {
        if (!e.currentTarget.open) onClose();
      }}
      className="scan-screen m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-[#02100d] p-0 text-white"
    >
      <RadarCanvas
        blips={blips}
        rangeKm={range}
        mode={mode}
        run={run}
        accent={accent}
        still={still}
        onTurn={(s) => sound?.sweep(s)}
        onFound={(b, pan) => {
          sound?.ping(Boolean(b.label), pan);
          setFound((n) => n + 1);
        }}
      />
      {/* Light around the edges: green while scanning, then the colour of the result. */}
      <div key={mode} aria-hidden className={`scan-edge ${mode === "scan" ? "scan-edge-on" : mode === "done" ? "scan-edge-done" : ""}`} style={{ color: accent }} />

      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 p-3">
        <button type="button" onClick={() => onMute(!muted)} aria-pressed={!muted} aria-label="Sound" className="scan-round">
          {muted ? <VolumeX aria-hidden className="size-6" /> : <Volume2 aria-hidden className="size-6" />}
        </button>
        <button type="button" onClick={onClose} aria-label="Close the scan" className="scan-round">
          <X aria-hidden className="size-6" />
        </button>
      </div>

      {(phase === "scan" || phase === "locating") && (
        <div className="absolute inset-x-0 bottom-0 z-10 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
          <p role="status" className="font-display text-2xl font-extrabold">
            {phase === "locating" ? "Finding your location…" : `Scanning ${target?.area.name}…`}
          </p>
          {phase === "scan" ? (
            <p aria-hidden className="mt-1 text-lg text-[#8ff5d8] tabular-nums">
              {found} signals found
            </p>
          ) : (
            <>
              <p className="mt-1 text-base text-[#c9f5e8]">Your location stays on this device.</p>
              <button
                type="button"
                className="btn mt-3 bg-white text-[#02100d]"
                onClick={() => {
                  latest.current++;
                  setNote("");
                  setPhase("pick");
                }}
              >
                Choose an area
              </button>
            </>
          )}
        </div>
      )}

      {(phase === "pick" || phase === "failed") && (
        <div className="scan-panel">
          <h2 className="page-title">{phase === "pick" ? "Choose an area to scan" : "The scan did not finish"}</h2>
          {phase === "failed" ? (
            <>
              <p role="alert" className="mt-2 text-base">
                The reports could not be loaded. Check your connection and try again.
              </p>
              <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => target && void scan(target.area, target.centre, target.own)}>
                <RotateCw aria-hidden className="size-5" /> Try again
              </button>
            </>
          ) : (
            <>
              {note && (
                <p role="status" className="mt-2 text-base text-[#c9f5e8]">
                  {note}
                </p>
              )}
              <button
                type="button"
                className="btn btn-primary mt-4 w-full"
                onClick={() => {
                  setPhase("locating");
                  locate();
                }}
              >
                <LocateFixed aria-hidden className="size-5" /> Use my location
              </button>
              <ul className="mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                {areas
                  .toSorted((a, b) => a.name.localeCompare(b.name))
                  .map((a) => (
                    <li key={a.slug} className="flex">
                      <button type="button" onClick={() => void scan(a, a, false)} className="scan-row w-full">
                        <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: CONCERN_META[a.level].colour }} />
                        <span className="min-w-0">{a.name}</span>
                      </button>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </div>
      )}

      {phase === "done" && result && target && (
        <div className="scan-panel" aria-live="polite">
          <p className="inline-flex rounded-full px-3 py-1 text-sm font-bold text-[#06141d]" style={{ backgroundColor: accent }}>
            {CONCERN_META[result.area.level].label} concern
          </p>
          <h2 className="page-title mt-2">{result.area.name}</h2>
          <p className="mt-1 text-base text-[#c9f5e8]">
            {result.area.count === 0 ? `No reviewed reports in the last ${days} days. That does not mean there is no risk.` : `${result.area.count} reviewed report${result.area.count === 1 ? "" : "s"} in the last ${days} days`}
          </p>
          {target.own && distanceKm(target.centre, target.area) > 2 && <p className="text-base text-[#c9f5e8]">This is the nearest area we cover, {Math.round(distanceKm(target.centre, target.area))} km from you.</p>}

          {result.alerts.length > 0 && (
            <section aria-label="Active safety alerts" className="mt-4 space-y-2">
              {result.alerts.map((a) => (
                <div key={a.id} className="tone-fill tone-orange rounded-2xl p-3">
                  <p data-i18n="exact" className="font-display text-lg font-bold">
                    {a.title}
                  </p>
                  <p data-i18n="exact" className="mt-0.5 text-base">
                    {a.body}
                  </p>
                </div>
              ))}
            </section>
          )}

          {result.area.categoryCounts.length > 0 && (
            <ul aria-label="Reports by type" className="mt-4 flex flex-wrap gap-2">
              {result.area.categoryCounts.map((c) => (
                <li key={c.slug} className="flex items-center gap-2 rounded-full bg-white py-1 pr-3 pl-1 text-sm font-semibold text-ink">
                  <span className="grid size-7 place-items-center rounded-full text-white tabular-nums" style={{ backgroundColor: c.colour }}>
                    {c.count}
                  </span>
                  <span>{c.name}</span>
                </li>
              ))}
            </ul>
          )}

          {result.posts.length > 0 && (
            <section aria-labelledby="scan-reports" className="mt-5">
              <h3 id="scan-reports" className="card-title">
                Latest reports
              </h3>
              <ul className="mt-2 space-y-2">
                {result.posts.slice(0, 4).map((p) => (
                  <li key={p.id} className="flex">
                    <Link href={`/posts/${p.id}`} onClick={onClose} className="scan-row w-full">
                      <span aria-hidden className="h-10 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: p.category.colour }} />
                      <span className="min-w-0">
                        <span data-i18n="exact" className="block font-semibold">
                          {p.title}
                        </span>
                        <span className="flex flex-wrap gap-x-3 text-sm text-[#c9f5e8]">
                          <span>{relativeTime(p.publishedAt)}</span>
                          {p.isDemo && <span>Demo content</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={`/areas/${result.area.slug}`} onClick={onClose} className="mt-1 inline-flex min-h-11 items-center font-semibold text-[#8ff5d8] underline underline-offset-4">
                See the whole area
              </Link>
            </section>
          )}

          {result.safetyInstructions[0]?.tip && (
            <section aria-labelledby="scan-tip" className="mt-4 rounded-2xl bg-white p-3 text-ink">
              <h3 id="scan-tip" className="card-title">
                Stay safe here
              </h3>
              <p className="mt-1 text-base">{result.safetyInstructions[0].tip}</p>
            </section>
          )}

          {nearby.length > 0 && (
            <section aria-labelledby="scan-near" className="mt-5">
              <h3 id="scan-near" className="card-title">
                Scan nearby
              </h3>
              <ul className="mt-2 space-y-2">
                {nearby.map((a) => (
                  <li key={a.slug} className="flex">
                    <button type="button" onClick={() => void scan(a, a, false)} className="scan-row w-full">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg font-bold text-[#06141d] tabular-nums" style={{ backgroundColor: CONCERN_META[a.level].colour }}>
                        {a.count}
                      </span>
                      <span className="min-w-0 flex-1 font-semibold">{a.name}</span>
                      <span className="shrink-0 text-sm text-[#c9f5e8]">{a.km < 1 ? "under 1 km" : `${Math.round(a.km)} km`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary flex-1" onClick={() => void scan(target.area, target.centre, target.own)}>
              <RotateCw aria-hidden className="size-5" /> Scan again
            </button>
            <button
              type="button"
              className="btn flex-1 bg-white text-[#02100d]"
              onClick={() => {
                setNote("");
                setPhase("pick");
              }}
            >
              <MapPin aria-hidden className="size-5" /> Another area
            </button>
            <Link href="/report" onClick={onClose} className="btn btn-report w-full">
              <PlusCircle aria-hidden className="size-5" /> Report a concern
            </Link>
          </div>
          <p className="mt-4 text-sm text-[#c9f5e8]">The scan shows reports checked by moderators. It cannot detect crime as it happens. In danger, call 112.</p>
        </div>
      )}
    </dialog>
  );
}
