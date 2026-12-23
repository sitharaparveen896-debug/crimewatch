"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { registerSchema, safeNextPath } from "@/lib/validation";
import { FormField } from "@/components/ui/FormField";
import { useToast } from "@/components/ui/Toast";

export function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const next = safeNextPath(params.get("next"));
  const [values, setValues] = useState({ name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = (k: keyof typeof values) => (e: ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = registerSchema.safeParse(values);
    const fe: Record<string, string> = {};
    if (!parsed.success) for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
    if (values.password !== values.confirm) fe.confirm = "Passwords do not match.";
    setErrors(fe);
    if (!parsed.success || fe.confirm) return;

    setPending(true);
    const res = await apiFetch<{ user: { alias: string } }>("/api/auth/register", { method: "POST", json: parsed.data });
    setPending(false);
    if (!res.ok) {
      setErrors(res.error.fieldErrors ?? {});
      setFormError(res.error.error);
      return;
    }
    toast(`Account created. You will appear publicly as ${res.data.user.alias}.`);
    router.push(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger-ink ring-1 ring-danger/40">
          {formError}
        </p>
      )}
      <FormField
        id="name"
        label="Your name (private)"
        autoComplete="name"
        value={values.name}
        onChange={set("name")}
        error={errors.name}
        hint="Never shown publicly. Posts and comments use a random alias like Citizen-4821."
        required
      />
      <FormField id="email" label="Email (private)" type="email" autoComplete="email" value={values.email} onChange={set("email")} error={errors.email} required />
      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        value={values.password}
        onChange={set("password")}
        error={errors.password}
        hint="At least 8 characters."
        required
      />
      <FormField
        id="confirm"
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        value={values.confirm}
        onChange={set("confirm")}
        error={errors.confirm}
        required
      />
      <p className="text-xs text-muted">
        By creating an account you agree to the{" "}
        <Link href="/terms" className="font-semibold text-brand underline">
          terms of use
        </Link>{" "}
        and the{" "}
        <Link href="/privacy" className="font-semibold text-brand underline">
          privacy notice
        </Link>
        . Your name and email are never shown publicly.
      </p>
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={`/login${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
