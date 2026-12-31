"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { OPEN_SOS } from "@/components/sos/open";
import { resumeSos, useSos } from "@/components/sos/sos-store";

const SosDialog = dynamic(() => import("@/components/sos/SosDialog"), { ssr: false });

/** Staff pages and forms, where the button would cover fields. The numbers at the top of the page stay. */
const HIDDEN = /^\/(report|admin|police|sos|login|register)(\/|$)/;

/** The red SOS button. One press sends the alert after 3 seconds; closing the screen before that stops it. */
export function SosButton() {
  return (
    <Suspense fallback={null}>
      <Launcher />
    </Suspense>
  );
}

function Launcher() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const on = useSos().phase === "sent";
  const close = useCallback(() => {
    setOpen(false);
    setTimeout(() => button.current?.focus(), 0);
  }, []);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_SOS, show);
    resumeSos();
    // The SOS button in the notification bar of the Android app opens the site with ?sos=1.
    const url = new URL(window.location.href);
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (url.searchParams.has("sos")) {
      timer = setTimeout(() => {
        const now = new URL(window.location.href);
        now.searchParams.delete("sos"); // so that a reload does not open it again
        window.history.replaceState(window.history.state, "", now);
        show();
      }, 0);
    }
    return () => {
      clearTimeout(timer);
      window.removeEventListener(OPEN_SOS, show);
    };
  }, []);

  return (
    <>
      {!HIDDEN.test(pathname) && (
        <button
          ref={button}
          type="button"
          onClick={() => setOpen(true)}
          onPointerEnter={() => void import("@/components/sos/SosDialog")}
          aria-label={on ? "Your SOS is active" : "Emergency SOS"}
          aria-haspopup="dialog"
          className={`sos-button fixed right-1 bottom-[calc(10.25rem+env(safe-area-inset-bottom))] z-[990] grid size-[4.5rem] place-items-center rounded-full bg-[#d3121f] font-display text-[1.6875rem] font-extrabold text-white shadow-lg ring-4 hover:bg-[#a50d18] lg:right-5 lg:bottom-[5.25rem] ${on ? "ring-[#ffd400]" : "ring-white"}`}
        >
          <span data-i18n="raw">SOS</span>
        </button>
      )}
      {open && <SosDialog onClose={close} />}
    </>
  );
}
