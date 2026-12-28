"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";

const OUTPUT = 768;
const MAX_ZOOM = 4;

interface Point {
  x: number;
  y: number;
}

/**
 * Crops a picture to a square before upload. Drag to move it; zoom with the
 * slider, the wheel or two fingers; arrow keys and + / - work as well.
 * The crop is kept in picture pixels: a centre point and a zoom of 1 to 4.
 */
export function CropDialog({ src, busy, onSave, onCancel, onUnreadable }: { src: string; busy: boolean; onSave: (file: File) => void; onCancel: () => void; onUnreadable: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0, zoom: 1 });

  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);

  const sideAt = (zoom: number) => (size ? Math.min(size.w, size.h) / zoom : 1);
  const side = sideAt(crop.zoom);

  /** Moves by picture pixels and multiplies the zoom, without leaving the picture. */
  function change(dx: number, dy: number, factor = 1) {
    if (!size || busy) return;
    setCrop((c) => {
      const zoom = Math.min(MAX_ZOOM, Math.max(1, c.zoom * factor));
      const half = sideAt(zoom) / 2;
      return { zoom, x: Math.min(size.w - half, Math.max(half, c.x + dx)), y: Math.min(size.h - half, Math.max(half, c.y + dy)) };
    });
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const before = pointers.current.get(e.pointerId);
    if (!before) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, now);
    const perPixel = side / e.currentTarget.clientWidth;
    const share = other ? 0.5 : 1; // with two fingers, each one moves the picture half as far
    const spread = (p: Point) => (other ? Math.max(10, Math.hypot(p.x - other.x, p.y - other.y)) : 1);
    change((before.x - now.x) * perPixel * share, (before.y - now.y) * perPixel * share, spread(now) / spread(before));
  }

  const onPointerEnd = (e: PointerEvent) => void pointers.current.delete(e.pointerId);

  function onKeyDown(e: KeyboardEvent) {
    const step = side * 0.04;
    const move = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step], "+": [0, 0, 1.1], "=": [0, 0, 1.1], "-": [0, 0, 1 / 1.1] } as Record<string, [number, number, number?]>)[e.key];
    if (!move) return;
    e.preventDefault();
    change(...move);
  }

  function save() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = OUTPUT;
    const ctx = canvas.getContext("2d");
    if (!ctx || !image.current || !size) return onUnreadable();
    ctx.fillStyle = "#ffffff"; // JPEG has no transparency
    ctx.fillRect(0, 0, OUTPUT, OUTPUT);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image.current, crop.x - side / 2, crop.y - side / 2, side, side, 0, 0, OUTPUT, OUTPUT);
    canvas.toBlob((blob) => (blob ? onSave(new File([blob], "picture.jpg", { type: "image/jpeg" })) : onUnreadable()), "image/jpeg", 0.9);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="crop-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      onClose={(e) => {
        // The browser can still force a close on a second Escape.
        if (!e.currentTarget.open) onCancel();
      }}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[min(28rem,calc(100vw-1rem))] max-w-none overflow-y-auto rounded-3xl bg-surface p-4 text-ink shadow-2xl backdrop:bg-ink/60 sm:p-5"
    >
      <h2 id="crop-title" className="section-title">
        Crop your picture
      </h2>
      <p id="crop-help" className="mt-1 text-sm text-muted">
        Drag to move. Use the slider or two fingers to zoom.
      </p>

      <div
        role="group"
        tabIndex={0}
        aria-label="Picture position. Use the arrow keys to move and plus or minus to zoom."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onWheel={(e) => change(0, 0, e.deltaY < 0 ? 1.08 : 1 / 1.08)}
        onKeyDown={onKeyDown}
        className="relative mx-auto mt-3 aspect-square w-[min(100%,52dvh)] cursor-grab touch-none overflow-hidden rounded-2xl bg-ink select-none active:cursor-grabbing"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a local file that has not been uploaded */}
        <img
          ref={image}
          src={src}
          alt=""
          draggable={false}
          onLoad={(e) => {
            const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
            setSize({ w, h });
            setCrop({ x: w / 2, y: h / 2, zoom: 1 });
          }}
          onError={onUnreadable}
          className="pointer-events-none absolute max-w-none"
          style={
            size
              ? { width: `${(size.w / side) * 100}%`, height: `${(size.h / side) * 100}%`, left: `${(0.5 - crop.x / side) * 100}%`, top: `${(0.5 - crop.y / side) * 100}%` }
              : { opacity: 0 }
          }
        />
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(13_34_48/0.55)] ring-3 ring-white" />
      </div>

      <div className="mt-3 flex items-center gap-3">
        <ZoomOut aria-hidden className="size-5 shrink-0" />
        <input
          type="range"
          aria-label="Zoom"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          disabled={!size || busy}
          onChange={(e) => change(0, 0, Number(e.target.value) / crop.zoom)}
          className="h-11 min-w-0 flex-1 accent-brand"
        />
        <ZoomIn aria-hidden className="size-5 shrink-0" />
      </div>

      <div className="mt-3 flex gap-2">
        <button type="button" className="btn btn-primary flex-1" disabled={!size || busy} onClick={save}>
          {busy ? "Saving…" : "Save picture"}
        </button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}
