"use client";

import { useId, useState, type FormEvent } from "react";
import { useAction } from "@/components/admin/useAction";
import { PasswordInput } from "@/components/ui/PasswordInput";

export type FieldSpec =
  | { name: string; label: string; type: "text" | "email" | "password" | "color"; hint?: string; maxLength?: number; required?: boolean; wide?: boolean }
  | { name: string; label: string; type: "textarea"; hint?: string; maxLength?: number; required?: boolean; wide?: boolean }
  | { name: string; label: string; type: "number"; hint?: string; step?: number; min?: number; max?: number; required?: boolean; wide?: boolean }
  | { name: string; label: string; type: "datetime"; hint?: string; required?: boolean; wide?: boolean }
  | { name: string; label: string; type: "select"; options: { value: string; label: string }[]; hint?: string; required?: boolean; wide?: boolean }
  | { name: string; label: string; type: "checkbox"; hint?: string; wide?: boolean };

export type FormValues = Record<string, string | number | boolean>;

interface Props {
  fields: FieldSpec[];
  initial: FormValues;
  endpoint: string;
  method: "POST" | "PATCH";
  submitLabel: string;
  /** Clear the form after a successful create. */
  resetOnSuccess?: boolean;
  onDone?: () => void;
}

/** Config-driven create/edit form for admin records, with inline field errors (Section 7.1). */
export function RecordForm({ fields, initial, endpoint, method, submitLabel, resetOnSuccess, onDone }: Props) {
  const uid = useId();
  const [values, setValues] = useState<FormValues>(initial);
  const { run, busy, errors } = useAction();
  const set = (k: string, v: string | number | boolean) => setValues((s) => ({ ...s, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body: FormValues = {};
    for (const f of fields) {
      const v = values[f.name];
      if (f.type === "number") body[f.name] = v === "" || v === undefined ? "" : Number(v);
      else if (f.type === "checkbox") body[f.name] = Boolean(v);
      else if (f.type === "datetime") body[f.name] = v ? new Date(String(v)).toISOString() : "";
      else body[f.name] = typeof v === "string" ? v : String(v ?? "");
    }
    const ok = await run(endpoint, method, body);
    if (ok) {
      if (resetOnSuccess) setValues(initial);
      onDone?.();
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {fields.map((f) => {
        const id = `${uid}-${f.name}`;
        const err = errors.fields[f.name];
        const describedBy = [err ? `${id}-err` : "", f.hint ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;
        const common = { id, "aria-invalid": err ? true : undefined, "aria-describedby": describedBy } as const;
        const wide = f.wide || f.type === "textarea";
        return (
          <div key={f.name} className={wide ? "sm:col-span-2" : undefined}>
            {f.type === "checkbox" ? (
              <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-sm font-medium text-ink">
                <input {...common} type="checkbox" className="size-5 accent-brand" checked={Boolean(values[f.name])} onChange={(e) => set(f.name, e.target.checked)} />
                {f.label}
              </label>
            ) : (
              <>
                <label htmlFor={id} className="label">
                  {f.label}
                </label>
                {f.type === "textarea" ? (
                  <textarea {...common} className="input min-h-24" maxLength={f.maxLength} value={String(values[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} />
                ) : f.type === "select" ? (
                  <select {...common} className="input" value={String(values[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)}>
                    {f.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : f.type === "password" ? (
                  <PasswordInput {...common} maxLength={f.maxLength} autoComplete="new-password" value={String(values[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} />
                ) : (
                  <input
                    {...common}
                    className={`input ${f.type === "color" ? "h-11 p-1" : ""}`}
                    type={f.type === "datetime" ? "datetime-local" : f.type}
                    step={f.type === "number" ? (f.step ?? "any") : undefined}
                    min={f.type === "number" ? f.min : undefined}
                    max={f.type === "number" ? f.max : undefined}
                    maxLength={"maxLength" in f ? f.maxLength : undefined}
                    autoComplete="off"
                    value={String(values[f.name] ?? "")}
                    onChange={(e) => set(f.name, e.target.value)}
                  />
                )}
              </>
            )}
            {f.hint && (
              <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
                {f.hint}
              </p>
            )}
            {err && (
              <p id={`${id}-err`} className="field-error">
                {err}
              </p>
            )}
          </div>
        );
      })}
      {errors.message && Object.keys(errors.fields).length === 0 && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger-ink ring-1 ring-danger/40 sm:col-span-2">
          {errors.message}
        </p>
      )}
      <div className="sm:col-span-2">
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

