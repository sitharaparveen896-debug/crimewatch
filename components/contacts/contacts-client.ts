import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";

export interface Contact {
  id: string;
  label: string;
}
export interface Accounts {
  contacts: Contact[];
  /** People who chose this account. */
  chosenBy: Contact[];
}

/** Trusted accounts of the signed-in person; "guest" without a login. */
export function useAccounts() {
  const [accounts, setAccounts] = useState<Accounts | "guest" | "failed" | null>(null);
  const load = useCallback(async () => {
    const res = await apiFetch<Accounts>("/api/me/contacts", { cache: "no-store" });
    setAccounts(res.ok ? res.data : res.error.status === 401 ? "guest" : "failed");
  }, []);
  useEffect(() => {
    const first = setTimeout(load, 0);
    return () => clearTimeout(first);
  }, [load]);
  return { accounts, load };
}

/** Sends the live link ("id.key") to trusted accounts. Returns how many got it, or an error. */
export async function sendWalkTo(contacts: string[], link: string): Promise<{ sent: number } | { error: string }> {
  const res = await apiFetch<{ sent: number }>("/api/me/walk", { method: "POST", json: { contacts, link } });
  return res.ok ? res.data : { error: res.error.error };
}