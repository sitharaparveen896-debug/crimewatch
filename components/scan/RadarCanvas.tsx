"use client";

import { useEffect, useRef } from "react";

export interface Blip {
  id: string;
  /** Direction from the centre in radians, clockwise from north */
  bearing: number;
  km: number;
  colour: string;
  /** Areas are large and named, single reports are small dots */
  label?: string;
}

export interface RadarProps {
  blips: Blip[];
  rangeKm: number;
  /** "idle" before a scan, "scan" while it runs, "done" with the results open */
  mode: "idle" | "scan" | "done";
  /** Raise it to forget what was found and start again */
  run: number;
  /** Colour of the concern level, shown when the scan is done */
  accent: string;
  still: boolean;
  onTurn: (seconds: number) => void;
  onFound: (blip: Blip, pan: number) => void;
}

/** Seconds for one turn of the beam. */
export const TURN = 2.6;
const TAU = Math.PI * 2;
const GREEN = "47,245,190";

/** The radar picture. Decoration only: everything it shows is also in the results as text. */
export function RadarCanvas(props: RadarProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  useEffect(() => {
    live.current = props;
  });

  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext("2d");
    if (!el || !g) return;
    let frame = 0;
    let last = performance.now();
    let angle = 0;
    let run = -1;
    let mode = "";
    let doneAt = 0;
    let place: { x: number; y: number; r: number } | null = null;
    let found = new Map<string, number>();
    const font = getComputedStyle(document.body).fontFamily;

    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      const p = live.current;
      const dt = Math.min(0.5, (now - last) / 1000);
      last = now;

      const w = el!.clientWidth;
      const h = el!.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (el!.width !== Math.round(w * dpr) || el!.height !== Math.round(h * dpr)) {
        el!.width = Math.round(w * dpr);
        el!.height = Math.round(h * dpr);
      }

      if (p.run !== run) {
        run = p.run;
        found = new Map();
        angle = 0;
        if (p.mode === "scan" && !p.still) p.onTurn(TURN);
      }
      if (p.mode !== mode) {
        mode = p.mode;
        if (mode === "done") doneAt = now;
      }

      // The radar moves aside for the results: up on phones, left on wide screens.
      const wide = w >= 1024;
      const panel = p.mode === "done";
      const goal = panel
        ? wide
          ? { x: (w - 480) / 2, y: h / 2, r: Math.min(w - 480, h) * 0.42 }
          : { x: w / 2, y: h * 0.2, r: Math.min(w * 0.42, h * 0.15) }
        : { x: w / 2, y: h * 0.47, r: Math.min(w * 0.44, h * 0.36) };
      const ease = p.still || !place ? 1 : 1 - Math.exp(-dt * 6);
      place ??= goal;
      place = { x: place.x + (goal.x - place.x) * ease, y: place.y + (goal.y - place.y) * ease, r: place.r + (goal.r - place.r) * ease };
      const { x: cx, y: cy, r } = place;
      const far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));

      const before = angle;
      if (!p.still) {
        angle += (dt / (p.mode === "scan" ? TURN : 5)) * TAU;
        if (angle >= TAU) {
          angle -= TAU;
          if (p.mode === "scan") p.onTurn(TURN);
        }
      }

      g!.setTransform(dpr, 0, 0, dpr, 0, 0);
      g!.globalCompositeOperation = "source-over";
      g!.fillStyle = "#02100d";
      g!.fillRect(0, 0, w, h);

      // Glow around the centre.
      const base = g!.createRadialGradient(cx, cy, 0, cx, cy, far);
      base.addColorStop(0, `rgba(${GREEN},0.2)`);
      base.addColorStop(0.45, `rgba(${GREEN},0.06)`);
      base.addColorStop(1, `rgba(${GREEN},0)`);
      g!.fillStyle = base;
      g!.fillRect(0, 0, w, h);

      // The beam lights the whole screen.
      const beam = angle - Math.PI / 2;
      g!.globalCompositeOperation = "lighter";
      if (!p.still && "createConicGradient" in g!) {
        const trail = g!.createConicGradient(beam, cx, cy);
        const power = p.mode === "scan" ? 0.62 : 0.26;
        trail.addColorStop(0, `rgba(${GREEN},0)`);
        trail.addColorStop(0.68, `rgba(${GREEN},0)`);
        trail.addColorStop(0.93, `rgba(${GREEN},${power * 0.38})`);
        trail.addColorStop(1, `rgba(${GREEN},${power})`);
        g!.fillStyle = trail;
        g!.beginPath();
        g!.arc(cx, cy, far, 0, TAU);
        g!.fill();
      }

      // Rings, lines and distances.
      g!.lineWidth = 1;
      for (let i = 1; (r / 4) * i < far; i++) {
        g!.strokeStyle = `rgba(${GREEN},${i % 4 === 0 ? 0.5 : i < 4 ? 0.26 : 0.1})`;
        g!.beginPath();
        g!.arc(cx, cy, (r / 4) * i, 0, TAU);
        g!.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        g!.strokeStyle = `rgba(${GREEN},${i % 2 ? 0.07 : 0.2})`;
        g!.beginPath();
        g!.moveTo(cx, cy);
        g!.lineTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far);
        g!.stroke();
      }
      g!.strokeStyle = `rgba(${GREEN},0.55)`;
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU;
        const inner = r - (i % 6 ? 4 : 10);
        g!.beginPath();
        g!.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        g!.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        g!.stroke();
      }
      g!.globalCompositeOperation = "source-over";
      g!.textAlign = "center";
      g!.textBaseline = "middle";
      g!.font = `600 13px ${font}`;
      g!.fillStyle = `rgba(${GREEN},0.95)`;
      if (r > 90) {
        g!.fillText("N", cx, cy - r - 13);
        g!.textAlign = "right";
        for (const i of r > 130 ? [2, 4] : [4]) g!.fillText(`${(p.rangeKm / 4) * i} km`, cx + (r / 4) * i - (i === 4 ? 12 : 6), cy + 11);
      }

      // The beam's bright edge.
      if (!p.still) {
        g!.save();
        g!.shadowColor = `rgb(${GREEN})`;
        g!.shadowBlur = 18;
        g!.strokeStyle = `rgba(200,255,236,${p.mode === "scan" ? 0.95 : 0.45})`;
        g!.lineWidth = 2;
        g!.beginPath();
        g!.moveTo(cx, cy);
        g!.lineTo(cx + Math.cos(beam) * far, cy + Math.sin(beam) * far);
        g!.stroke();
        g!.restore();
      }

      // Signals light up when the beam reaches them, then fade to a steady glow.
      const names: { text: string; x: number; y: number }[] = [];
      const dots: { x: number; y: number }[] = [];
      for (const b of p.blips) {
        const away = Math.min(1, b.km / p.rangeKm) * r;
        const x = cx + Math.sin(b.bearing) * away;
        const y = cy - Math.cos(b.bearing) * away;
        const passed = angle >= before ? b.bearing >= before && b.bearing < angle : b.bearing >= before || b.bearing < angle;
        if (p.mode !== "idle" && (p.still || passed || (p.mode === "done" && !found.has(b.id)))) {
          const first = !found.has(b.id);
          found.set(b.id, now);
          if (first && p.mode === "scan" && !p.still) p.onFound(b, (x - cx) / (w / 2));
        }
        const at = found.get(b.id);
        if (at === undefined) continue;
        const age = p.still ? 9 : (now - at) / 1000;
        const light = 0.45 + 0.55 * Math.exp(-age * 1.3);
        const size = b.label ? 7 : 4;
        const halo = size * (3 + 3.5 * light);
        const glow = g!.createRadialGradient(x, y, 0, x, y, halo);
        glow.addColorStop(0, b.colour);
        glow.addColorStop(1, "transparent");
        g!.globalAlpha = light * 0.8;
        g!.fillStyle = glow;
        g!.beginPath();
        g!.arc(x, y, halo, 0, TAU);
        g!.fill();
        g!.globalAlpha = 1;
        if (age < 1) {
          g!.strokeStyle = b.colour;
          g!.globalAlpha = 1 - age;
          g!.lineWidth = 2;
          g!.beginPath();
          g!.arc(x, y, size + age * 30, 0, TAU);
          g!.stroke();
          g!.globalAlpha = 1;
        }
        g!.fillStyle = b.colour;
        g!.strokeStyle = "#ffffff";
        g!.lineWidth = b.label ? 2 : 1;
        g!.beginPath();
        g!.arc(x, y, size, 0, TAU);
        g!.fill();
        g!.stroke();

        if (b.label) {
          dots.push({ x, y });
          names.push({ text: b.label, x, y });
        }
      }

      // Names go on top. One that would cover another name or dot is left out; the results list has them all.
      const boxes: { x: number; y: number; half: number }[] = [];
      g!.font = `700 14px ${font}`;
      g!.textAlign = "center";
      for (const n of r > 90 ? names : []) {
        const half = g!.measureText(n.text).width / 2 + 7;
        const x = Math.max(half + 4, Math.min(w - half - 4, n.x));
        const y = n.y + 22;
        if (boxes.some((o) => Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < 24)) continue;
        if (dots.some((o) => (o.x !== n.x || o.y !== n.y) && Math.abs(o.x - x) < half + 8 && Math.abs(o.y - y) < 19)) continue;
        boxes.push({ x, y, half });
        g!.fillStyle = "rgba(2,16,13,0.82)";
        g!.beginPath();
        g!.roundRect(x - half, y - 11, half * 2, 22, 6);
        g!.fill();
        g!.fillStyle = "#ffffff";
        g!.fillText(n.text, x, y + 1);
      }

      // Centre.
      g!.fillStyle = "#ffffff";
      g!.beginPath();
      g!.arc(cx, cy, 4, 0, TAU);
      g!.fill();
      g!.strokeStyle = `rgba(${GREEN},0.9)`;
      g!.lineWidth = 2;
      g!.beginPath();
      g!.arc(cx, cy, 9, 0, TAU);
      g!.stroke();

      // One wave of light in the colour of the result.
      const since = (now - doneAt) / 1400;
      if (p.mode === "done" && since < 1 && !p.still) {
        g!.globalCompositeOperation = "lighter";
        g!.globalAlpha = (1 - since) * 0.9;
        g!.strokeStyle = p.accent;
        g!.lineWidth = 26 * (1 - since) + 2;
        g!.beginPath();
        g!.arc(cx, cy, Math.max(1, since * far), 0, TAU);
        g!.stroke();
        g!.globalAlpha = 1;
      }
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />;
}
