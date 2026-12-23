"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { profileSchema } from "@/lib/validation";
import { FormField } from "@/components/ui/FormField";
import { useToast } from "@/components/ui/Toast";

export function ProfileNameForm({ initialName }: { initialName: string }) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const toast = useToast();
  const router = useRouter();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = profileSchema.safeParse({ name });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    setPending(true);
    const res = await apiFetch("/api/me", { method: "PATCH", json: parsed.data });
    setPending(false);
    if (!res.ok) {
      setError(res.error.fieldErrors?.name ?? res.error.error);
      return;
    }
    toast("Profile updated.");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex-1">
        <FormField id="profile-name" label="Name (private)" value={name} onChange={(e) => setName(e.target.value)} error={error} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending || name.trim() === initialName}>
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
