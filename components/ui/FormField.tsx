import type { InputHTMLAttributes, ReactNode } from "react";
import { PasswordInput } from "@/components/ui/PasswordInput";

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
}

/** Labelled input with an inline error tied via aria-describedby. */
export function FormField({ id, label, error, hint, ...input }: Props) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {input.type === "password" ? (
        <PasswordInput id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
      ) : (
        <input id={id} className="input" aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
