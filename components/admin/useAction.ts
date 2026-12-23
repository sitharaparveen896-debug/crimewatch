"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/components/ui/Toast";

export interface ActionErrors {
  message?: string;
  fields: Record<string, string>;
  blockers?: string[];
}

/**
 * Calls an admin/police API, shows a toast and refreshes server data.
 * Returns true on success so callers can close dialogs or reset forms.
 */
export function useAction() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const [errors, setErrors] = useState<ActionErrors>({ fields: {} });

  const run = useCallback(
    async <T extends { message?: string }>(url: string, method: "POST" | "PATCH" | "DELETE", json?: unknown, opts: { redirectTo?: string; quiet?: boolean } = {}) => {
      setBusy(true);
      setErrors({ fields: {} });
      const res = await apiFetch<T & { blockers?: string[] }>(url, { method, json });
      setBusy(false);
      if (!res.ok) {
        const body = res.error as typeof res.error & { blockers?: string[] };
        setErrors({ message: body.error, fields: body.fieldErrors ?? {}, blockers: body.blockers });
        toast(body.error, "error");
        return null;
      }
      if (!opts.quiet && res.data.message) toast(res.data.message);
      startTransition(() => {
        if (opts.redirectTo) router.push(opts.redirectTo);
        router.refresh();
      });
      return res.data;
    },
    [router, toast],
  );

  return { run, busy, errors, setErrors };
}
