"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, Crop, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { ACCEPTED_IMAGE_EXT } from "@/lib/validation-report";
import { Avatar } from "@/components/profile/Avatar";
import { CropDialog } from "@/components/profile/CropDialog";
import { useToast } from "@/components/ui/Toast";

export function PictureForm({ alias, picture }: { alias: string; picture: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Picture in the crop window: a chosen file, or the saved picture. */
  const [cropping, setCropping] = useState<string | null>(null);
  const router = useRouter();
  const toast = useToast();

  useEffect(() => {
    if (cropping?.startsWith("blob:")) return () => URL.revokeObjectURL(cropping);
  }, [cropping]);

  function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same file can be chosen again
    if (!file) return;
    setError(null);
    setCropping(URL.createObjectURL(file));
  }

  async function upload(file: File) {
    setBusy(true);
    const body = new FormData();
    body.set("image", file);
    const res = await apiFetch("/api/me/picture", { method: "PUT", body });
    setBusy(false);
    setCropping(null);
    if (!res.ok) return setError(res.error.error);
    toast("Profile picture updated.");
    router.refresh();
  }

  async function remove() {
    setError(null);
    setBusy(true);
    const res = await apiFetch("/api/me/picture", { method: "DELETE" });
    setBusy(false);
    if (!res.ok) return setError(res.error.error);
    toast("Profile picture removed.");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar alias={alias} picture={picture} className="size-24 text-4xl" />
      <div className="min-w-0 flex-1 basis-60 space-y-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => input.current?.click()} aria-describedby="picture-hint">
            <Camera aria-hidden className="size-5" /> {busy ? "Saving…" : picture ? "Change picture" : "Add a picture"}
          </button>
          {picture && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setCropping(picture);
                }}
              >
                <Crop aria-hidden className="size-5" /> Crop
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={remove}>
                <Trash2 aria-hidden className="size-5" /> Remove
              </button>
            </>
          )}
        </div>
        <p id="picture-hint" className="text-sm text-muted">
          Only you see this picture. Your posts and comments always show your nickname without it, so you stay anonymous.
        </p>
        <input ref={input} type="file" accept={ACCEPTED_IMAGE_EXT} onChange={choose} className="sr-only" tabIndex={-1} aria-label="Choose a profile picture" />
        {cropping && (
          <CropDialog
            src={cropping}
            busy={busy}
            onSave={(file) => void upload(file)}
            onCancel={() => setCropping(null)}
            onUnreadable={() => {
              setCropping(null);
              setError("This picture could not be opened. Try a JPG, PNG or WebP file.");
            }}
          />
        )}
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
