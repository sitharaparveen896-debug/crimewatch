"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { nicknameSchema, phoneSchema, profileSchema } from "@/lib/validation";
import { FormField } from "@/components/ui/FormField";
import { useToast } from "@/components/ui/Toast";

const KINDS = {
  nickname: {
    label: "Nickname (public)",
    note: "Everyone sees this on your posts and comments. A change also updates your earlier ones.",
    hint: "3 to 20 characters. Do not use your real name if you want to stay anonymous.",
    max: 20,
    url: "/api/me/nickname",
    method: "PUT",
    schema: nicknameSchema,
    done: "Nickname changed.",
  },
  phone: {
    label: "Phone number (optional)",
    note: "Only sent with an SOS, so that the police, admins and your trusted contacts can call you.",
    hint: "Leave it empty to remove it.",
    max: 24,
    url: "/api/me/phone",
    method: "PUT",
    schema: phoneSchema,
    done: "Phone number saved.",
  },
  name: { label: "Name (private)", note: "Only you, the moderators and people you alert see this.", hint: undefined, max: 60, url: "/api/me", method: "PATCH", schema: profileSchema, done: "Name changed." },
} as const;

/** Shows the nickname or the private name, with an Edit button that opens the field. */
export function ProfileNameForm({ kind, value }: { kind: keyof typeof KINDS; value: string }) {
  const { label, note, hint, max, url, method, schema, done } = KINDS[kind];
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const toast = useToast();
  const router = useRouter();

  function close() {
    setDraft(null);
    setError(undefined);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({ [kind]: draft });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    setPending(true);
    const res = await apiFetch(url, { method, json: parsed.data });
    setPending(false);
    if (!res.ok) return setError(res.error.fieldErrors?.[kind] ?? res.error.error);
    close();
    toast(done);
    router.refresh();
  }

  if (draft === null) {
    return (
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-ink">{label}</p>
          <p className="text-lg font-semibold break-words text-brand">{value}</p>
          <p className="text-sm text-muted">{note}</p>
        </div>
        <button type="button" className="btn btn-secondary shrink-0" onClick={() => setDraft(value)} aria-label={`Edit ${label.toLowerCase()}`}>
          <Pencil aria-hidden className="size-4" /> Edit
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <FormField id={`profile-${kind}`} label={label} value={draft} maxLength={max} autoFocus autoComplete="off" onChange={(e) => setDraft(e.target.value)} error={error} hint={hint} />
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={pending || draft.trim() === value}>
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
