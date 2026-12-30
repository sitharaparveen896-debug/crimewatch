"use client";

import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";

/** Takes a photo with the computer's camera. Phones open their own camera app instead (see ReportForm). */
export function CameraDialog({ onPhoto, onClose }: { onPhoto: (file: File) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const el = dialog.current;
    let stream: MediaStream | null = null;
    let here = true;
    el?.showModal();
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1600 } }, audio: false });
        if (!here) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) video.current.srcObject = s;
      } catch (e) {
        if (!here) return;
        const name = e instanceof DOMException ? e.name : "";
        setProblem(name === "NotAllowedError" ? "The camera is blocked for this site. Allow it in your browser, or choose a photo instead." : "No camera could be opened. Choose a photo instead.");
      }
    }
    void start();
    return () => {
      here = false;
      stream?.getTracks().forEach((t) => t.stop()); // switches the camera light off
      el?.close();
    };
  }, []);

  function take() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")?.drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (blob) onPhoto(new File([blob], "photo.jpg", { type: "image/jpeg" }));
        else setProblem("The photo could not be taken. Please try again.");
      },
      "image/jpeg",
      0.9,
    );
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Take a photo"
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation(); // the report form behind it stays open
        onClose();
      }}
      className="m-auto w-[min(40rem,calc(100vw-1rem))] max-w-none space-y-3 overflow-hidden rounded-3xl bg-surface p-3 text-ink shadow-2xl backdrop:bg-ink/70"
    >
      {problem ? (
        <p role="alert" className="p-3 text-base font-semibold">
          {problem}
        </p>
      ) : (
        <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} className="aspect-video max-h-[70dvh] w-full rounded-2xl bg-ink object-contain" />
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onClose} className="btn btn-secondary">
          Cancel
        </button>
        <button type="button" onClick={take} disabled={!ready || problem !== null} className="btn btn-report">
          <Camera aria-hidden className="size-[18px]" /> Take photo
        </button>
      </div>
    </dialog>
  );
}
