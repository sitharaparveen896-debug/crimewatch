"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Flag } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { FLAG_REASONS } from "@/lib/validation-content";
import { useToast } from "@/components/ui/Toast";

/** Flag a post or comment for moderator review (FR-19). Open to everyone. */
export function FlagButton({ targetType, targetId, compact = false }: { targetType: "REPORT" | "COMMENT"; targetId: string; compact?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [reason, setReason] = useState<string>(FLAG_REASONS[0]);
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const toast = useToast();
  const what = targetType === "REPORT" ? "post" : "comment";

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    const res = await apiFetch<{ message: string }>("/api/flags", {
      method: "POST",
      json: { targetType, targetId, reason: details.trim() ? `${reason}: ${details.trim()}` : reason },
    });
    setPending(false);
    if (!res.ok) return setError(res.error.fieldErrors?.reason ?? res.error.error);
    dialog.current?.close();
    setDetails("");
    setError(undefined);
    toast(res.data.message);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted hover:bg-tint hover:text-danger-ink ${compact ? "min-w-11 justify-center" : ""}`}
        aria-label={`Flag this ${what} for review`}
      >
        <Flag aria-hidden className="size-4" />
        {!compact && <span>Flag</span>}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-surface p-0 shadow-2xl backdrop:bg-ink/50"
      >
        <form onSubmit={onSubmit} className="space-y-4 p-5">
          <h2 id={`${id}-title`} className="text-lg font-bold text-ink">
            Flag this {what}
          </h2>
          <p className="text-sm text-muted">Flags go to the moderation queue. A moderator will review it and can remove it if it breaks the rules.</p>
          <fieldset className="space-y-1">
            <legend className="label">Reason</legend>
            {FLAG_REASONS.map((r) => (
              <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-tint">
                <input type="radio" name={`${id}-reason`} value={r} checked={reason === r} onChange={() => setReason(r)} className="size-4 accent-brand" />
                {r}
              </label>
            ))}
          </fieldset>
          <div>
            <label htmlFor={`${id}-details`} className="label">
              Details (optional)
            </label>
            <textarea id={`${id}-details`} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={400} rows={2} className="input" />
          </div>
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="btn btn-danger" disabled={pending}>
              {pending ? "Sending…" : "Send flag"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
