"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { loginSchema, safeNextPath } from "@/lib/validation";
import { FormField } from "@/components/ui/FormField";

const DEMO_ACCOUNTS = [
  { label: "Citizen", email: "citizen@demo.local", password: "citizen123" },
  { label: "Admin", email: "admin@demo.local", password: "admin123" },
  { label: "Police", email: "police@demo.local", password: "police123" },
];

export function LoginForm({ showDemo }: { showDemo: boolean }) {
  const params = useSearchParams();
  const next = safeNextPath(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const fe: Record<string, string> = {};
      for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
      setErrors(fe);
      return;
    }
    setErrors({});
    setPending(true);
    const res = await apiFetch<{ user: { alias: string; role: string } }>("/api/auth/login", { method: "POST", json: parsed.data });
    if (!res.ok) {
      setPending(false);
      setErrors(res.error.fieldErrors ?? {});
      setFormError(res.error.error);
      return;
    }
    const { role } = res.data.user;
    const home = role === "ADMIN" ? "/admin" : role === "POLICE" ? "/police" : "/";
    // Do not send someone to a staff area their role cannot open.
    const staffArea = next.match(/^\/(admin|police)(?=[/?#]|$)/)?.[0];
    const dest = next === "/" || (staffArea && staffArea !== home) ? home : next;
    // A full page load drops anything cached while logged out. The button stays
    // busy until the next page appears.
    window.location.replace(dest);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger-ink ring-1 ring-danger/40">
          {formError}
        </p>
      )}
      <FormField id="email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        required
      />
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Logging in…" : "Log in"}
      </button>
      <p className="text-center text-sm text-muted">
        New here?{" "}
        <Link href={`/register${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand underline">
          Create an anonymous account
        </Link>
      </p>

      {showDemo && (
        <div className="rounded-xl bg-tint p-3 ring-1 ring-edge">
          <p className="text-xs font-semibold text-muted">Local demo accounts</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                className="btn btn-secondary px-3 text-xs"
                onClick={() => {
                  setEmail(a.email);
                  setPassword(a.password);
                }}
              >
                Fill {a.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}
