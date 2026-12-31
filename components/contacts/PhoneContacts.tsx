"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { BookUser, Trash2, UserPlus } from "lucide-react";
import { cleanPhone, MAX_CONTACTS, readContacts, saveContacts, showPhone, type TrustedContact } from "@/lib/sos";

/** Contact picker of Chrome on Android; other browsers do not have it. */
type Picker = { select(what: string[], options: { multiple: boolean }): Promise<{ name?: string[]; tel?: string[] }[]> };
const picker = () => (navigator as Navigator & { contacts?: Picker }).contacts;

const never = () => () => {};

/** Phone numbers for WhatsApp and SMS, kept only on this device. */
export function PhoneContacts() {
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  return inBrowser ? <List /> : null;
}

function List() {
  const [contacts, setContacts] = useState<TrustedContact[]>(readContacts);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  function keep(list: TrustedContact[]) {
    setContacts(list);
    setProblem(saveContacts(list) ? null : "This browser does not let us save contacts. They stay only until you close this screen.");
  }

  function add(e: FormEvent) {
    e.preventDefault();
    const number = cleanPhone(phone);
    if (!name.trim()) return setProblem("Enter a name.");
    if (!number) return setProblem("Enter a mobile number with 10 digits, or with the country code, such as +971.");
    if (contacts.some((c) => c.phone === number)) return setProblem("This number is already in your list.");
    keep([...contacts, { id: crypto.randomUUID(), name: name.trim().slice(0, 40), phone: number }]);
    setName("");
    setPhone("");
    setAdding(false);
  }

  async function pick() {
    try {
      const [person] = (await picker()?.select(["name", "tel"], { multiple: false })) ?? [];
      if (!person) return;
      setName(person.name?.[0] ?? "");
      setPhone(person.tel?.[0] ?? "");
      setProblem(null);
    } catch {
      setProblem("Your phone contacts could not be opened. Type the number instead.");
    }
  }

  return (
    <div data-phones className="space-y-2">
      {contacts.map((c) => (
        <div key={c.id} data-contact className="flex items-center gap-2 rounded-2xl pl-3 ring-1 ring-edge-strong">
          <div className="min-w-0 flex-1 py-2">
            <p data-i18n="raw" className="truncate text-lg leading-tight font-bold">
              {c.name}
            </p>
            <p data-i18n="raw" className="text-sm text-muted tabular-nums">
              {showPhone(c.phone)}
            </p>
          </div>
          <button type="button" onClick={() => keep(contacts.filter((x) => x.id !== c.id))} aria-label="Remove contact" className="grid size-12 shrink-0 place-items-center rounded-xl text-muted hover:bg-tint">
            <Trash2 aria-hidden className="size-5" />
          </button>
        </div>
      ))}
      {adding ? (
        <form onSubmit={add} noValidate className="space-y-3 rounded-2xl p-3 ring-1 ring-edge-strong">
          {picker() && (
            <button type="button" onClick={() => void pick()} className="btn btn-secondary w-full">
              <BookUser aria-hidden className="size-[18px]" /> Choose from phone contacts
            </button>
          )}
          <div>
            <label htmlFor="sos-name" className="label">
              Name
            </label>
            <input id="sos-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" className="input" />
          </div>
          <div>
            <label htmlFor="sos-phone" className="label">
              WhatsApp number
            </label>
            <input id="sos-phone" value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" maxLength={24} autoComplete="off" className="input" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setProblem(null);
              }}
              className="btn btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save
            </button>
          </div>
        </form>
      ) : (
        contacts.length < MAX_CONTACTS && (
          <button type="button" onClick={() => setAdding(true)} className="btn btn-secondary w-full">
            <UserPlus aria-hidden className="size-[18px]" /> Add a phone number
          </button>
        )
      )}
      {problem && (
        <p role="alert" className="field-error">
          {problem}
        </p>
      )}
      <p className="text-sm text-muted">Contacts are saved only on this device. Add only people who agreed to it.</p>
    </div>
  );
}