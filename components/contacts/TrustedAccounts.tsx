"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Search, Trash2, UserPlus } from "lucide-react";
import { useAccounts, type Contact } from "@/components/contacts/contacts-client";
import { useToast } from "@/components/ui/Toast";
import { apiFetch } from "@/lib/api-client";

interface Props {
  /** Where to come back to after the login. */
  next: string;
  /** With these, contacts can be ticked for a walk. Null: not touched yet, so all are chosen. */
  chosen?: string[] | null;
  onChosen?: (ids: string[]) => void;
}

/** Trusted contacts among the CrimeWatch accounts: search, add, tick and remove. */
export function TrustedAccounts({ next, chosen, onChosen }: Props) {
  const { accounts, load } = useAccounts();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; labels: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  if (accounts === null) return <p className="text-base text-muted">Loading…</p>;
  if (accounts === "failed")
    return (
      <button type="button" onClick={() => void load()} className="btn btn-secondary w-full">
        Try again
      </button>
    );
  if (accounts === "guest")
    return (
      <div className="space-y-2">
        <p className="text-base text-muted">Log in to choose people who have a CrimeWatch account.</p>
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn btn-secondary w-full">
          Log in
        </Link>
      </div>
    );

  const { contacts, chosenBy } = accounts;
  const ticked = chosen ?? contacts.map((c) => c.id);
  const word = q.trim();

  function typed(value: string) {
    setQ(value);
    clearTimeout(timer.current);
    const mine = ++latest.current;
    const wanted = value.trim();
    if (wanted.length < 2) return setFound(null);
    timer.current = setTimeout(async () => {
      const res = await apiFetch<{ found: string[] }>(`/api/me/contacts?q=${encodeURIComponent(wanted)}`, { cache: "no-store" });
      if (mine !== latest.current) return;
      if (!res.ok) toast(res.error.error, "error");
      setFound({ q: wanted, labels: res.ok ? res.data.found : [] });
    }, 250);
  }

  async function add(label: string) {
    if (busy) return;
    setBusy(true);
    const res = await apiFetch<{ contact: Contact }>("/api/me/contacts", { method: "POST", json: { label } });
    setBusy(false);
    if (!res.ok) return toast(res.error.error, "error");
    if (chosen) onChosen?.([...chosen, res.data.contact.id]);
    setQ("");
    setFound(null);
    toast("Trusted contact added.");
    void load();
  }

  async function remove(c: Contact) {
    const res = await apiFetch(`/api/me/contacts/${c.id}`, { method: "DELETE" });
    if (!res.ok) return toast(res.error.error, "error");
    if (chosen) onChosen?.(chosen.filter((x) => x !== c.id));
    void load();
  }

  return (
    <div data-accounts className="space-y-3">
      {contacts.length > 0 && (
        <ul className="space-y-2">
          {contacts.map((c) => (
            <li key={c.id} className="flex min-h-14 items-center gap-2 rounded-2xl pl-3 ring-1 ring-edge-strong">
              {onChosen ? (
                <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={ticked.includes(c.id)} onChange={(e) => onChosen(e.target.checked ? [...ticked, c.id] : ticked.filter((x) => x !== c.id))} className="size-6 shrink-0 accent-brand" />
                  <span data-i18n="raw" className="min-w-0 text-lg font-bold break-words">
                    {c.label}
                  </span>
                </label>
              ) : (
                <span data-i18n="raw" className="min-w-0 flex-1 text-lg font-bold break-words">
                  {c.label}
                </span>
              )}
              <button type="button" onClick={() => void remove(c)} aria-label="Remove contact" className="grid size-12 shrink-0 place-items-center rounded-xl text-muted hover:bg-tint">
                <Trash2 aria-hidden className="size-5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div>
        <label htmlFor="account-search" className="label">
          Find a CrimeWatch account
        </label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-brand" />
          <input id="account-search" type="search" value={q} onChange={(e) => typed(e.target.value)} placeholder="Nickname or full email" maxLength={254} autoComplete="off" autoCapitalize="none" className="input !pl-10" />
        </div>
        <div role="status">
          {word.length >= 2 && found?.q !== word && <p className="mt-1.5 text-sm text-muted">Searching…</p>}
          {word.length >= 2 && found?.q === word && found.labels.length === 0 && <p className="mt-1.5 text-sm text-muted">No account found. Ask the person for their nickname or email.</p>}
        </div>
        {word.length >= 2 && found?.q === word && found.labels.length > 0 && (
          <ul aria-label="Accounts" className="mt-2 space-y-1.5">
            {found.labels.map((label) => {
              const have = contacts.some((c) => c.label === label);
              return (
                <li key={label}>
                  <button type="button" onClick={() => void add(label)} disabled={busy || have} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-tint px-3 text-left hover:bg-tint-hover">
                    <span data-i18n="raw" className="min-w-0 flex-1 text-lg font-bold break-words">
                      {label}
                    </span>
                    {have ? <Check aria-hidden className="size-6 shrink-0 text-brand" /> : <UserPlus aria-hidden className="size-6 shrink-0 text-brand" />}
                    <span className="sr-only">{have ? "Added" : "Add"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="text-sm text-muted">They are alerted when you press SOS, and see your name, phone number and location then.</p>

      {chosenBy.length > 0 && !onChosen && (
        <div className="space-y-2">
          <h4 className="font-semibold text-ink">People who chose you</h4>
          <ul className="space-y-2">
            {chosenBy.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-2xl p-2 pl-3 ring-1 ring-edge-strong">
                <span data-i18n="raw" className="min-w-24 flex-1 font-bold break-words">
                  {c.label}
                </span>
                <button type="button" onClick={() => void remove(c)} className="btn btn-secondary">
                  Take me off
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}