"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { apiFetch } from "@/lib/api-client";
import { changeEmailSchema, changePasswordSchema } from "@/lib/validation";
import { FormAlert } from "@/components/ui/FormAlert";
import { FormField } from "@/components/ui/FormField";
import { useToast } from "@/components/ui/Toast";

/** Shared submit logic: check in the browser, send, show field errors. */
function useAccountForm<T extends Record<string, string>>(empty: T, schema: z.ZodType, endpoint: string, done: string) {
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();

  const field = (name: keyof T & string) => ({
    value: values[name],
    error: errors[name],
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFailure(null);
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const i of parsed.error.issues) found[String(i.path[0])] ??= i.message;
      setErrors(found);
      return;
    }
    setErrors({});
    setBusy(true);
    const res = await apiFetch(endpoint, { method: "PUT", json: values });
    setBusy(false);
    if (!res.ok) {
      setErrors(res.error.fieldErrors ?? {});
      if (!res.error.fieldErrors) setFailure(res.error.error);
      return;
    }
    setValues(empty);
    toast(done);
    router.refresh();
  }

  return { field, submit, busy, failure };
}

export function EmailForm({ current }: { current: string }) {
  const f = useAccountForm({ email: "", password: "" }, changeEmailSchema, "/api/me/email", "Email changed. Use the new one next time you log in.");
  return (
    <form onSubmit={f.submit} noValidate className="space-y-4">
      <p className="text-muted">
        Now: <strong className="font-semibold break-all text-ink">{current}</strong>
      </p>
      {f.failure && <FormAlert>{f.failure}</FormAlert>}
      <FormField id="new-email" label="New email" type="email" autoComplete="email" {...f.field("email")} />
      <FormField id="email-password" label="Current password" type="password" autoComplete="current-password" {...f.field("password")} />
      <button type="submit" className="btn btn-primary" disabled={f.busy}>
        {f.busy ? "Saving…" : "Change email"}
      </button>
    </form>
  );
}

export function PasswordForm() {
  const f = useAccountForm({ currentPassword: "", newPassword: "" }, changePasswordSchema, "/api/me/password", "Password changed. Other devices have been signed out.");
  return (
    <form onSubmit={f.submit} noValidate className="space-y-4">
      {f.failure && <FormAlert>{f.failure}</FormAlert>}
      <FormField id="current-password" label="Current password" type="password" autoComplete="current-password" {...f.field("currentPassword")} />
      <FormField id="new-password" label="New password" type="password" autoComplete="new-password" hint="At least 8 characters. Every other device is signed out." {...f.field("newPassword")} />
      <button type="submit" className="btn btn-primary" disabled={f.busy}>
        {f.busy ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
