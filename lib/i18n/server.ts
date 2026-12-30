import "server-only";
import { createTranslator, type Translate } from "@/lib/i18n/core";
import ml from "./ml.json";
import ta from "./ta.json";
import hi from "./hi.json";

const byLocale: Record<string, Translate> = { ml: createTranslator(ml), ta: createTranslator(ta), hi: createTranslator(hi) };
const all = Object.values(byLocale);

/** For text that leaves the site, such as push notifications. */
export const translatorFor = (locale: string): Translate => byLocale[locale] ?? ((s) => s);

/** The known translations of a text, so a search in Malayalam, Tamil or Hindi finds English posts. */
export function translationsOf(text: string, between = " "): string {
  return all.map((t) => t(text, true)).filter((s) => s !== text).join(between);
}