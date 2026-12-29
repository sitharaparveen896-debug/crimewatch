import "server-only";
import { createTranslator } from "@/lib/i18n/core";
import ml from "./ml.json";
import ta from "./ta.json";
import hi from "./hi.json";

const all = [ml, ta, hi].map((d) => createTranslator(d));

/** The known translations of a text, so a search in Malayalam, Tamil or Hindi finds English posts. */
export function translationsOf(text: string): string {
  return all.map((t) => t(text, true)).filter((s) => s !== text).join(" ");
}