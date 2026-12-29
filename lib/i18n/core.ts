/** Languages and the text lookup. No React here, so the server search uses it too. */
export const LOCALES = [
  { code: "en", name: "English", short: "EN" },
  { code: "ml", name: "മലയാളം", short: "മല" },
  { code: "ta", name: "தமிழ்", short: "தமி" },
  { code: "hi", name: "हिन्दी", short: "हिं" },
] as const;
export type Locale = (typeof LOCALES)[number]["code"];
export type Dictionary = Record<string, string>;

export const LANG_KEY = "cw-lang";
export const isLocale = (v: unknown): v is Locale => LOCALES.some((l) => l.code === v);

export type Translate = (text: string, exact?: boolean) => string;

const NUMBER = /\d+(?:[.,:]\d+)*/g;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Puts the numbers of the original back where the translation has "#". */
function fill(translation: string, numbers: string[]) {
  let i = 0;
  return translation.replace(/#/g, () => numbers[i++] ?? "");
}

/**
 * English text in, translated text out, or the same text when there is no
 * translation. Dictionary keys are the English texts, with "#" for a number and
 * "{}" for a changing part (an area name, for example), which is translated too.
 * `exact` skips the "{}" rules: used on text written by visitors, so a comment is
 * never half translated.
 */
export function createTranslator(dictionary: Dictionary): Translate {
  const lower = new Map(Object.entries(dictionary).map(([k, v]) => [k.toLowerCase(), v]));
  const rules = Object.entries(dictionary)
    .filter(([k]) => k.includes("{}"))
    .sort((a, b) => b[0].length - a[0].length)
    .map(([k, v]) => ({ re: new RegExp(`^${escape(k).replace(/\\\{\\\}/g, "(.+?)").replace(/#/g, "(\\d+(?:[.,:]\\d+)*)")}$`, "i"), slots: k.match(/\{\}|#/g) ?? [], v }));
  const cache = new Map<string, string>();

  function lookup(s: string, exact: boolean): string | undefined {
    const whole = lower.get(s.toLowerCase());
    if (whole !== undefined) return fill(whole, s.match(NUMBER) ?? []);
    const numbers = s.match(NUMBER);
    if (numbers) {
      const hit = lower.get(s.replace(NUMBER, "#").toLowerCase());
      if (hit !== undefined) return fill(hit, numbers);
    }
    if (exact) return undefined;
    for (const { re, slots, v } of rules) {
      const m = re.exec(s);
      if (!m) continue;
      const parts = slots.map((kind, i) => ({ kind, text: m[i + 1] }));
      const numbersIn = parts.filter((p) => p.kind === "#").map((p) => p.text);
      const words = parts.filter((p) => p.kind === "{}").map((p) => translate(p.text));
      let w = 0;
      // "{2}" picks a part by position, for languages with another word order.
      return fill(v, numbersIn).replace(/\{(\d?)\}/g, (_, n: string) => (n ? words[Number(n) - 1] : words[w++]) ?? "");
    }
    if (s.includes(" · ")) {
      const parts = s.split(" · ");
      const done = parts.map((p) => translate(p));
      if (done.some((p, i) => p !== parts[i])) return done.join(" · ");
    }
    return undefined;
  }

  function translate(text: string, exact = false): string {
    const s = text.replace(/\s+/g, " ").trim();
    if (!/[A-Za-z]/.test(s)) return text;
    const key = (exact ? "=" : "~") + s;
    let out = cache.get(key);
    if (out === undefined) {
      out = lookup(s, exact) ?? "";
      if (cache.size > 5000) cache.clear();
      cache.set(key, out);
    }
    if (!out) return text;
    return (/^\s/.test(text) ? " " : "") + out + (/\s$/.test(text) ? " " : "");
  }
  return translate;
}