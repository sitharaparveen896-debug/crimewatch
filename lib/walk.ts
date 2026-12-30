import { distanceKm, type Pin } from "@/lib/pin";

/** Walk With Me: the rules for the route, the timer and the questions. No browser parts, so it can be tested alone. */

export type Point = [lng: number, lat: number];
export interface WalkRoute {
  points: Point[];
  metres: number;
  seconds: number;
  /** No walking route was found: a straight line, checked less strictly. */
  straight: boolean;
}
export interface Fix extends Pin {
  /** Accuracy in metres. */
  acc: number;
  time: number;
}
/** What the app asks the person. An unanswered question about the route or the time is shown to the followers. */
export interface Question {
  why: "route" | "late" | "arrive";
  at: number;
}
export interface Share {
  id: string;
  /** Lets this phone, and nobody else, change the shared walk. */
  token: string;
  /** Only in the link and on this phone. Our server never gets it. */
  key: string;
}
export interface Walk {
  to: string;
  dest: Pin;
  route: WalkRoute;
  startedAt: number;
  /** Time by which the person wants to have arrived. */
  eta: number;
  pos: Fix | null;
  trail: Point[];
  offSince: number | null;
  /** "I am okay" beside the route holds until then. */
  okUntil: number;
  question: Question | null;
  askedArrive: boolean;
  sos: boolean;
  share: Share | null;
  ended: { how: "ARRIVED" | "STOPPED"; at: number; told: boolean } | null;
  /** The tab that follows the phone, so two open tabs do not both do it. */
  owner: string;
}
export type WalkStatus = "WALKING" | "OFF_ROUTE" | "LATE" | "NO_ANSWER" | "SOS" | "ARRIVED" | "STOPPED";

/** What followers get, encrypted on the phone. After the walk it holds no location. */
export interface WalkView {
  to: string;
  status: WalkStatus;
  at: number;
  eta: number;
  dest?: Pin;
  route?: Point[];
  trail?: Point[];
  pos?: Fix;
}

export const MAX_WALK_KM = 25;
export const ANSWER_MS = 60_000;
const OFF_MS = 15_000;
const OK_MS = 5 * 60_000;
/** A rougher location says too little about the route. */
const ROUGH_M = 100;
const ROUTE_M = 60;
/** Places are rounded to about 100 m. */
const ARRIVE_M = 100;
const MAX_TRAIL = 300;

const EARTH_M = 6_371_000;
const RAD = Math.PI / 180;

/** Distance to the route, and how much of the route is left from the closest spot on it. */
export function alongRoute(p: Pin, points: Point[]): { off: number; left: number } {
  const cos = Math.cos(p.lat * RAD);
  // Flat map around the person, in metres.
  const xy = points.map(([lng, lat]) => [(lng - p.lng) * RAD * cos * EARTH_M, (lat - p.lat) * RAD * EARTH_M] as const);
  let off = xy[0] ? Math.hypot(...xy[0]) : Infinity;
  let left = 0;
  let after = 0;
  for (let i = xy.length - 1; i > 0; i--) {
    const [ax, ay] = xy[i - 1]!;
    const [bx, by] = xy[i]!;
    const length = Math.hypot(bx - ax, by - ay);
    const share = length ? Math.min(1, Math.max(0, -(ax * (bx - ax) + ay * (by - ay)) / length ** 2)) : 0;
    const d = Math.hypot(ax + share * (bx - ax), ay + share * (by - ay));
    if (d < off || i === xy.length - 1) {
      off = d;
      left = after + (1 - share) * length;
    }
    after += length;
  }
  return { off, left };
}

/** How far from the route still counts as on it. */
export function offLimit(route: WalkRoute, acc: number): number {
  return (route.straight ? Math.max(250, route.metres * 0.35) : ROUTE_M) + Math.min(acc, ROUTE_M);
}

export function straightRoute(from: Pin, to: Pin): WalkRoute {
  const metres = Math.round(distanceKm(from, to) * 1000);
  // Streets are longer than the straight line; 1.25 m/s is an easy walking pace.
  return { points: [[from.lng, from.lat], [to.lng, to.lat]], metres, seconds: Math.round((metres * 1.3) / 1.25), straight: true };
}

/** Walking time with a fifth on top, in steps of 5 minutes. */
export const suggestMinutes = (seconds: number) => Math.min(360, Math.max(5, Math.ceil((seconds * 1.2) / 300) * 5));

/** Drops points that lie within `metres` of the line, so a route stays small. */
export function thinOut(points: Point[], metres = 5): Point[] {
  if (points.length < 3) return points;
  const [first, last] = [points[0]!, points.at(-1)!];
  let far = 0;
  let at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = alongRoute({ lng: points[i]![0], lat: points[i]![1] }, [first, last]).off;
    if (d > far) [far, at] = [d, i];
  }
  if (far <= metres) return [first, last];
  return [...thinOut(points.slice(0, at + 1), metres).slice(0, -1), ...thinOut(points.slice(at), metres)];
}

/** A new location: is the person on the route, or at the destination? */
export function applyFix(w: Walk, fix: Fix, now: number): Walk {
  if (w.ended) return w;
  if (fix.acc > ROUGH_M) return w.pos && w.pos.acc <= ROUGH_M && now - w.pos.time < 60_000 ? w : { ...w, pos: fix };
  const last = w.trail.at(-1);
  const moved = !last || distanceKm({ lng: last[0], lat: last[1] }, fix) * 1000 >= 10;
  const trail = moved ? [...w.trail, [fix.lng, fix.lat] as Point].slice(-MAX_TRAIL) : w.trail;
  const off = alongRoute(fix, w.route.points).off > offLimit(w.route, fix.acc);
  const offSince = off ? (w.offSince ?? now) : null;
  const next: Walk = { ...w, pos: fix, trail, offSince, okUntil: off ? w.okUntil : 0 };
  // Back on the route in time: no answer needed. Once followers were warned, only an answer ends it.
  if (next.question?.why === "route" && !off && now - next.question.at < ANSWER_MS) next.question = null;
  if (next.question) return next;
  if (!next.askedArrive && distanceKm(fix, w.dest) * 1000 <= ARRIVE_M) return { ...next, askedArrive: true, question: { why: "arrive", at: now } };
  if (offSince !== null && now - offSince >= OFF_MS && now >= next.okUntil) next.question = { why: "route", at: now };
  return next;
}

/** Runs every second: is the time up? */
export function applyTick(w: Walk, now: number): Walk {
  if (w.ended || now < w.eta || (w.question && w.question.why !== "arrive")) return w;
  return { ...w, question: { why: "late", at: now } };
}

export type Answer = "okay" | "longer" | "not-yet" | "safe";
export function applyAnswer(w: Walk, answer: Answer, now: number): Walk {
  if (answer === "safe") return { ...w, sos: false, question: null };
  if (answer === "longer") return { ...w, eta: Math.max(w.eta, now) + 10 * 60_000, question: w.question?.why === "late" ? null : w.question };
  if (answer === "okay") return { ...w, question: null, okUntil: now + OK_MS };
  return { ...w, question: null };
}

export function statusOf(w: Walk, now: number): WalkStatus {
  if (w.ended) return w.ended.how;
  if (w.sos) return "SOS";
  if (!w.question || w.question.why === "arrive") return "WALKING";
  if (now - w.question.at >= ANSWER_MS) return "NO_ANSWER";
  return w.question.why === "route" ? "OFF_ROUTE" : "LATE";
}

export function viewOf(w: Walk, now: number): WalkView {
  const base = { to: w.to, status: statusOf(w, now), at: now, eta: w.eta };
  if (w.ended) return base;
  return { ...base, dest: w.dest, route: w.route.points, trail: w.trail, ...(w.pos && { pos: w.pos }) };
}

/** "24:05", or "1:24:05" from an hour on. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`;
}
export const showDistance = (metres: number) => (metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`);
export const showTime = (ms: number) => new Date(ms).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
