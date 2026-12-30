/** Emergency SOS: phone numbers, the message and its links. No browser parts, so it can be tested alone. */
export interface TrustedContact {
  id: string;
  name: string;
  /** Digits with the country code and without "+", as WhatsApp wants it. */
  phone: string;
}
export const MAX_CONTACTS = 5;

/** "098470 12345", "+91 98470 12345" and "0091…" all become 919847012345. Null when it cannot be a mobile number. */
export function cleanPhone(raw: string): string | null {
  if (!/^[\s\d+().-]+$/.test(raw)) return null;
  let digits = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("+")) return /^[1-9]\d{7,14}$/.test(digits) ? checkIndian(digits) : null;
  if (digits.startsWith("00")) return checkIndian(digits.slice(2));
  digits = digits.replace(/^0/, "");
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`; // without a country code it is an Indian number
  return /^91[6-9]\d{9}$/.test(digits) ? digits : null;
}
const checkIndian = (d: string) => (/^[1-9]\d{7,14}$/.test(d) && (!d.startsWith("91") || /^91[6-9]\d{9}$/.test(d)) ? d : null);

export const showPhone = (phone: string) => (/^91\d{10}$/.test(phone) ? `+91 ${phone.slice(2, 7)} ${phone.slice(7)}` : `+${phone}`);

export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;

/** Without a number, WhatsApp lets the person choose one or more chats. */
export const whatsappLink = (message: string, phone = "") => `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
export const smsLink = (message: string, phone: string) => `sms:+${phone}?body=${encodeURIComponent(message)}`;

/** Contacts are kept on this device only. */
const KEY = "cw-sos-contacts";
export function readContacts(): TrustedContact[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(list)) return [];
    return list
      .filter((c): c is TrustedContact => typeof c?.id === "string" && typeof c?.name === "string" && typeof c?.phone === "string" && /^[1-9]\d{7,14}$/.test(c.phone))
      .slice(0, MAX_CONTACTS);
  } catch {
    return [];
  }
}
/** False when the browser does not let the site store anything. */
export function saveContacts(list: TrustedContact[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}
