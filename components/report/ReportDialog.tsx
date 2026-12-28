"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";

type Ask = "draft" | "code" | null;

/** What would be lost if the form closed now. */
function unsaved(root: HTMLElement): Ask | "sending" {
  if (root.querySelector("form[aria-busy=true]")) return "sending";
  if (root.querySelector("[data-unsaved-code]")) return "code";
  const typed = [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("textarea, #contact")].some((f) => f.value.trim());
  return typed || root.querySelector("[data-picked-image]") ? "draft" : null;
}

/**
 * The report form as a pop-up over the page the visitor was on. Next.js keeps
 * the pop-up mounted after leaving /report by a link, so it renders nothing on
 * any other address; that also gives an empty form the next time.
 */
export function ReportDialog({ children }: { children: ReactNode }) {
  return usePathname() === "/report" ? <OpenDialog>{children}</OpenDialog> : null;
}

function OpenDialog({ children }: { children: ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [ask, setAsk] = useState<Ask>(null);
  /** One step back per closing: the browser also reports a close when the pop-up is removed. */
  const leaving = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    leaving.current = false;
    dialog?.showModal();
    return () => {
      leaving.current = true;
      dialog?.close();
    };
  }, []);

  function leave() {
    if (leaving.current) return;
    leaving.current = true;
    router.back();
  }

  function requestClose() {
    const risk = ref.current ? unsaved(ref.current) : null;
    if (risk === "sending") return; // the tracking code is on its way
    if (risk) setAsk(risk);
    else leave();
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="report-dialog-title"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return; // closing the photo chooser also sends "cancel"
        e.preventDefault();
        requestClose();
      }}
      onClose={(e) => {
        // The browser can still force a close on a second Escape.
        if (e.target === e.currentTarget && !e.currentTarget.open) leave();
      }}
      className="report-dialog m-auto max-h-[calc(100dvh-1rem)] w-[min(64rem,calc(100vw-1rem))] max-w-none flex-col overflow-hidden rounded-3xl bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/60 open:flex"
    >
      <header className="tone-fill tone-pink flex shrink-0 items-start gap-3 px-3 py-3 sm:px-5 sm:py-4">
        <div className="min-w-0 flex-1">
          <h2 id="report-dialog-title" className="page-title">
            Report a concern
          </h2>
          <p className="mt-0.5 text-sm">No name or account needed. A moderator checks every report first.</p>
        </div>
        <button type="button" onClick={requestClose} aria-label="Close the report form" className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[#9c1253] hover:bg-[#ffe3ee]">
          <X aria-hidden className="size-6" />
        </button>
      </header>
      {ask && (
        <div role="alertdialog" aria-labelledby="report-ask" className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-[#ffe9b8] px-3 py-3 sm:px-5">
          <p id="report-ask" className="font-semibold text-ink">
            {ask === "code" ? "Have you saved your tracking code? It cannot be shown again." : "Close the form? What you wrote will be lost."}
          </p>
          <div className="flex gap-2">
            <button type="button" autoFocus className="btn btn-primary" onClick={() => setAsk(null)}>
              {ask === "code" ? "Go back" : "Keep writing"}
            </button>
            <button type="button" className="btn btn-danger" onClick={leave}>
              {ask === "code" ? "Yes, close" : "Close"}
            </button>
          </div>
        </div>
      )}
      <div data-scroller className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5">
        {children}
      </div>
    </dialog>
  );
}
