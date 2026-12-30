"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { OPEN_EVENT, type OpenDetail } from "@/components/assistant/open";

const AssistantPanel = dynamic(() => import("@/components/assistant/AssistantPanel"), { ssr: false });

/** Pages with a form or a staff task: the button would only be in the way. */
const HIDDEN = /^\/(report|admin|police|login|register|walk)(\/|$)/;

/** The round chat button on every public page. The chat itself loads when it is first opened. */
export function Assistant() {
  return (
    <Suspense fallback={null}>
      <Launcher />
    </Suspense>
  );
}

function Launcher() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  /** Stays mounted after closing, so the conversation is still there. */
  const [loaded, setLoaded] = useState(false);
  const [start, setStart] = useState<OpenDetail | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const show = (e: Event) => {
      setStart((e as CustomEvent<OpenDetail>).detail);
      setLoaded(true);
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) setTimeout(() => button.current?.focus(), 0);
  }, []);
  const started = useCallback(() => setStart(null), []);

  const hidden = HIDDEN.test(pathname);
  return (
    <>
      {!hidden && !open && (
        <button
          ref={button}
          type="button"
          onClick={() => {
            setLoaded(true);
            setOpen(true);
          }}
          onPointerEnter={() => void import("@/components/assistant/AssistantPanel")}
          aria-label="Open the safety assistant"
          aria-haspopup="dialog"
          className="tone-fill tone-teal fixed right-3 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-[990] flex size-14 items-center justify-center gap-2 rounded-full font-semibold shadow-lg ring-2 ring-white lg:right-5 lg:bottom-5 lg:w-auto lg:px-5"
        >
          <MessageCircle aria-hidden className="size-6 shrink-0" />
          <span className="hidden lg:inline">Safety assistant</span>
        </button>
      )}
      {loaded && <AssistantPanel open={open && !hidden} start={start} onStarted={started} onClose={close} />}
    </>
  );
}
