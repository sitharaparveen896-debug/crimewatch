"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { useAction } from "@/components/admin/useAction";

interface Props {
  /** Button that opens the dialog. */
  label: ReactNode;
  buttonClass?: string;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  endpoint: string;
  method: "POST" | "PATCH" | "DELETE";
  /** Static body fields; a text field (if any) is merged in under `field.name`. */
  body?: Record<string, unknown>;
  field?: { name: string; label: string; placeholder?: string; minLength?: number; defaultValue?: string; hint?: string };
  redirectTo?: string;
  disabled?: boolean;
}

/**
 * Confirm-before-acting dialog for moderation actions, optionally asking for
 * a reason/note. Native <dialog>: focus is trapped and Escape closes it
 * (NFR-14 keyboard-operable dialogs).
 */
export function ActionDialog({ label, buttonClass = "btn btn-secondary", title, description, confirmLabel, danger, endpoint, method, body, field, redirectTo, disabled }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const [text, setText] = useState(field?.defaultValue ?? "");
  const { run, busy, errors, setErrors } = useAction();

  function open() {
    setErrors({ fields: {} });
    ref.current?.showModal();
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    const ok = await run(endpoint, method, { ...(body ?? {}), ...(field ? { [field.name]: text } : {}) }, { redirectTo });
    if (ok) {
      ref.current?.close();
      if (!field?.defaultValue) setText("");
    }
  }

  const fieldError = field ? errors.fields[field.name] : undefined;
  return (
    <>
      <button type="button" className={buttonClass} onClick={open} disabled={disabled}>
        {label}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={`${uid}-t`}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl bg-surface p-0 text-ink shadow-2xl shadow-ink/15 ring-1 ring-edge-strong backdrop:bg-ink/50 backdrop:backdrop-blur-sm"
      >
        <form onSubmit={confirm} className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={`${uid}-t`} className="text-lg font-bold">
              {title}
            </h2>
            <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="-m-2 grid size-10 place-items-center rounded-lg text-muted hover:bg-tint hover:text-ink">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {description && <div className="text-sm text-muted">{description}</div>}
          {field && (
            <div>
              <label htmlFor={`${uid}-f`} className="label">
                {field.label}
              </label>
              <textarea
                id={`${uid}-f`}
                className="input min-h-28"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={field.placeholder}
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={[fieldError ? `${uid}-e` : "", field.hint ? `${uid}-h` : ""].filter(Boolean).join(" ") || undefined}
              />
              {field.hint && (
                <p id={`${uid}-h`} className="mt-1 text-xs text-muted">
                  {field.hint}
                </p>
              )}
              {fieldError && (
                <p id={`${uid}-e`} className="field-error">
                  {fieldError}
                </p>
              )}
            </div>
          )}
          {errors.message && !fieldError && (
            <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger-ink ring-1 ring-danger/40">
              {errors.message}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn btn-secondary" onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button type="submit" className={`btn ${danger ? "btn-danger" : "btn-primary"}`} disabled={busy}>
              {busy ? "Working…" : confirmLabel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
