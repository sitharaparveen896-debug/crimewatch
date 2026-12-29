/**
 * JSX runtime that makes every text on the site translatable ("jsxImportSource"
 * in tsconfig.json). Text between tags becomes <Tx>, and elements with
 * a label, placeholder, alt or title become <TxHost>. Pages are written in plain
 * English and need no translation calls.
 *
 *   data-i18n="exact"  text from visitors: only translated when the whole text is known
 *   data-i18n="raw"    never translated
 */
import type { ElementType, Key } from "react";
import Link from "next/link";
import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from "react/jsx-runtime";
import { Tx, TxHost, TxLink } from "@/lib/i18n/client";

export { Fragment };
export type { JSX } from "react/jsx-runtime";

type Props = Record<string, unknown>;
const SKIP = new Set<unknown>(["script", "style", "title"]);
const isText = (c: unknown): c is string | number => typeof c === "string" || typeof c === "number";
const hasWords = (s: string) => /[A-Za-z]/.test(s);

/** "3", " comment", "s" are one text to a translator, so neighbours are joined first. */
function joinTexts(children: unknown[]): unknown[] {
  const out: unknown[] = [];
  for (const c of children) {
    if (c === null || c === undefined || typeof c === "boolean") {
      out.push(c); // keeps the position of conditional children
      continue;
    }
    let at = out.length - 1;
    while (at >= 0 && (out[at] === null || out[at] === undefined || typeof out[at] === "boolean")) at--;
    if (isText(c) && at >= 0 && isText(out[at])) {
      out[at] = `${out[at] as string}${c}`;
      out.push(null);
    } else out.push(c);
  }
  return out;
}

function prepare(type: unknown, props: Props): [unknown, Props] {
  if (SKIP.has(type) || props["data-i18n"] === "raw") return [type, props];
  const exact = props["data-i18n"] === "exact" || undefined;
  let next = props;
  const c = props.children;

  if (type === "option") {
    const text = Array.isArray(c) ? c.filter(isText).join("") : c;
    return [TxHost, { ...props, as: "option", children: text }];
  }
  if (type === "textarea") {
    // What is typed stays as it is; only the label and placeholder are translated.
  } else if (typeof c === "string") {
    if (hasWords(c)) next = { ...props, children: reactJsx(Tx, { s: c, exact }) };
  } else if (Array.isArray(c) && c.some((x) => typeof x === "string" && hasWords(x))) {
    next = { ...props, children: joinTexts(c).map((x) => (typeof x === "string" && hasWords(x) ? reactJsx(Tx, { s: x, exact }) : x)) };
  }

  const native = typeof type === "string";
  // Links, images and animated elements pass these on to the page. Server functions cannot be handed over, so they are left alone.
  const passable = native || (typeof type === "object" && type !== null) || (typeof type === "function" && "$$typeof" in type);
  if (type === Link && "aria-label" in props) return [TxLink, next];
  if (passable && ("aria-label" in props || "placeholder" in props || (props.alt && true) || (native && "title" in props))) {
    return [TxHost, { ...next, as: type }];
  }
  return [type, next];
}

export function jsx(type: ElementType, props: Props, key?: Key) {
  const [t, p] = prepare(type, props);
  return reactJsx(t as ElementType, p, key);
}

export function jsxs(type: ElementType, props: Props, key?: Key) {
  const [t, p] = prepare(type, props);
  return (Array.isArray(p.children) ? reactJsxs : reactJsx)(t as ElementType, p, key);
}