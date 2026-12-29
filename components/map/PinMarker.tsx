"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useRouter } from "next/navigation";
import { Marker, Popup } from "maplibre-gl";
import { useBaseMap } from "@/components/map/BaseMap";
import { useT } from "@/lib/i18n/client";
import type { Pin } from "@/lib/pin";

const pinSvg = (colour: string) =>
  `<svg viewBox="0 0 44 52" aria-hidden="true"><path d="M22 2C11.500 2 3 10.300 3 20.600 3 34.400 22 50 22 50s19-15.600 19-29.400C41 10.300 32.500 2 22 2Z" fill="${/^#[0-9a-f]{6}$/i.test(colour) ? colour : "#007a6c"}" stroke="#fff" stroke-width="3"/><circle cx="22" cy="21" r="7.500" fill="#fff"/></svg>`;

interface PinMarkerProps extends Pin {
  label: string;
  colour?: string;
  /** Opens a small card with a link when the pin is tapped. */
  popup?: { title: string; note: string; href: string; linkText: string };
}

/** Fixed map pin, drawn as SVG. */
export function PinMarker({ lat, lng, label, colour = "#d3222f", popup }: PinMarkerProps) {
  const map = useBaseMap()?.map;
  const router = useRouter();
  const { title, note, href, linkText } = popup ?? {};
  const t = useT();

  useEffect(() => {
    if (!map) return;
    const el = document.createElement("div");
    el.className = "map-pin";
    el.innerHTML = pinSvg(colour);
    const marker = new Marker({ element: el, anchor: "bottom" }).setLngLat([lng, lat]).addTo(map);
    el.setAttribute("aria-label", t(label));
    if (title && href) {
      // Built from text nodes: titles come from reports and must never be read as HTML.
      const card = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = t(title, true);
      const p = document.createElement("p");
      p.textContent = t(note ?? "");
      const a = document.createElement("a");
      a.href = href;
      a.textContent = t(linkText ?? "Open");
      a.onclick = (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        router.push(href);
      };
      card.append(strong, p, a);
      marker.setPopup(new Popup({ offset: 46, maxWidth: "240px" }).setDOMContent(card));
    }
    return () => void marker.remove();
  }, [map, lat, lng, label, colour, title, note, href, linkText, router, t]);
  return null;
}

/** One arrow-key press, about 100 m: the same step pins are rounded to. */
const STEP = 0.001;

/**
 * The visitor's own pin. Drag it by touch or mouse, tap the map, or use the
 * arrow keys. Until it is moved it is only a suggestion and nothing is picked.
 */
export function DraftPin({ pin, start, onPick }: { pin: Pin | null; start?: Pin; onPick: (pin: Pin) => void }) {
  const map = useBaseMap()?.map;
  const marker = useRef<Marker | null>(null);
  const t = useT();
  const at = pin ?? start;
  const lat = at?.lat;
  const lng = at?.lng;
  const placed = pin !== null;

  const pick = useEffectEvent((p: Pin) => onPick({ lat: p.lat, lng: p.lng }));
  // After a drag, settle on the rounded spot, or go back if the spot was refused.
  const settle = useEffectEvent(() => {
    if (at) marker.current?.setLngLat([at.lng, at.lat]);
  });

  useEffect(() => {
    if (!map) return;
    const el = document.createElement("div");
    el.className = "map-pin map-pin-draft";
    el.tabIndex = 0;
    el.innerHTML = `<span class="map-pin-body">${pinSvg("#cf1f6f")}</span><span class="map-pin-hint"></span>`;
    const mk = new Marker({ element: el, anchor: "bottom", draggable: true }).setLngLat(map.getCenter()).addTo(map);
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", t("Your pin. Drag it, or move it with the arrow keys."));
    el.querySelector(".map-pin-hint")!.textContent = t("Drag me");
    marker.current = mk;
    let timer: ReturnType<typeof setTimeout> | undefined;

    mk.on("dragstart", () => el.classList.add("is-dragging"));
    mk.on("dragend", () => {
      el.classList.remove("is-dragging");
      pick(mk.getLngLat());
      timer = setTimeout(() => settle(), 0);
    });
    el.addEventListener("keydown", (e) => {
      const move = { ArrowUp: [STEP, 0], ArrowDown: [-STEP, 0], ArrowLeft: [0, -STEP], ArrowRight: [0, STEP] }[e.key];
      if (!move) return;
      e.preventDefault();
      e.stopPropagation();
      const p = mk.getLngLat();
      pick({ lat: p.lat + move[0], lng: p.lng + move[1] });
    });
    const tap = map.on("click", (e) => {
      if ((e.originalEvent.target as Element | null)?.closest(".maplibregl-marker")) return;
      pick(e.lngLat);
    });
    return () => {
      clearTimeout(timer);
      tap.unsubscribe();
      mk.remove();
      marker.current = null;
    };
  }, [map, t]);

  useEffect(() => {
    const mk = marker.current;
    if (!mk) return;
    if (lat !== undefined && lng !== undefined) mk.setLngLat([lng, lat]);
    mk.getElement().dataset.placed = String(placed);
  }, [map, lat, lng, placed, t]);

  return null;
}
