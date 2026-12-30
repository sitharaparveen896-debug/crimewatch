"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useRef, useState } from "react";
import { usePathname } from "next/navigation";

const SosDialog = dynamic(() => import("@/components/sos/SosDialog"), { ssr: false });

/** Staff pages and forms, where the button would cover fields. The numbers at the top of the page stay. */
const HIDDEN = /^\/(report|admin|police|login|register)(\/|$)/;

/** The red SOS button. It only opens the SOS screen, so a tap by mistake calls and sends nothing. */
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
  const close = useCallback(() => {
    setOpen(false);
    setTimeout(() => button.current?.focus(), 0);
  }, []);
  if (HIDDEN.test(pathname)) return null;
  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
        onPointerEnter={() => void import("@/components/sos/SosDialog")}
        aria-label="Emergency SOS"
        aria-haspopup="dialog"
        className="sos-button fixed right-3 bottom-[calc(10.25rem+env(safe-area-inset-bottom))] z-[990] grid size-14 place-items-center rounded-full bg-[#d3121f] font-display text-lg font-extrabold text-white shadow-lg ring-2 ring-white hover:bg-[#a50d18] lg:right-5 lg:bottom-[5.25rem]"
      >
        <span data-i18n="raw">SOS</span>
      </button>
      {open && <SosDialog onClose={close} />}
    </>
  );
}
