/**
 * End-to-end encryption for a shared walk (AES-GCM). The key is made on the
 * phone and travels only in the part of the link after "#", which browsers do
 * not send to a server. Our database holds text that we cannot read.
 */
const toText = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const toBytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const load = (key: string) => crypto.subtle.importKey("raw", toBytes(key), "AES-GCM", false, ["encrypt", "decrypt"]);

export const newWalkKey = () => toText(crypto.getRandomValues(new Uint8Array(16)));

export async function seal(key: string, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await load(key), new TextEncoder().encode(JSON.stringify(value))));
  const all = new Uint8Array(iv.length + body.length);
  all.set(iv);
  all.set(body, iv.length);
  return toText(all);
}

/** Throws when the key is wrong or the text was changed. */
export async function unseal<T>(key: string, text: string): Promise<T> {
  const all = toBytes(text);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, await load(key), all.slice(12));
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

export const walkLink = (origin: string, share: { id: string; key: string }) => `${origin}/walk/live#${share.id}.${share.key}`;
export function readWalkLink(hash: string): { id: string; key: string } | null {
  const m = /^#([\w-]{22})\.([\w-]{22})$/.exec(hash);
  return m ? { id: m[1]!, key: m[2]! } : null;
}
