"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import type { MapPin } from "@/lib/queries/areas";
import type { MapArea } from "@/components/map/SafetyMapInner";
import { createRadarSound, type RadarSound } from "@/components/scan/radar-sound";

const ScanScreen = dynamic(() => import("@/components/scan/ScanScreen"), { ssr: false, loading: () => <div aria-hidden className="fixed inset-0 z-[2500] bg-[#02100d]" /> });
const MUTE_KEY = "cw-scan-muted";

function wasMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Opens the full-screen radar scan from the home page. */
export function ScanButton({ areas, pins, days }: { areas: MapArea[]; pins: MapPin[]; days: number }) {
  const [open, setOpen] = useState<{ sound: RadarSound | null; muted: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  function start() {
    const muted = wasMuted();
    setOpen({ sound: createRadarSound(muted), muted });
  }

  function mute(muted: boolean) {
    open?.sound?.mute(muted);
    setOpen((o) => o && { ...o, muted });
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      /* storage blocked: the choice lasts for this scan */
    }
  }

  function close() {
    if (!open) return;
    open.sound?.close();
    setOpen(null);
    setTimeout(() => button.current?.focus(), 0); // the page can take focus only after the scan is gone
  }

  return (
    <>
      <button ref={button} type="button" onClick={start} onPointerEnter={() => void import("@/components/scan/ScanScreen")} className="scan-button">
        <span aria-hidden className="scan-dial">
          <span />
        </span>
        <span className="min-w-0">
          <span className="block font-display text-lg leading-tight font-extrabold">Scan my area</span>
          <span className="block text-sm leading-tight">Reports and alerts around you</span>
        </span>
      </button>
      {open && <ScanScreen areas={areas} pins={pins} days={days} sound={open.sound} muted={open.muted} onMute={mute} onClose={close} />}
    </>
  );
}
