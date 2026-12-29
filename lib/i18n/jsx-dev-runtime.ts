/** Development version of jsx-runtime.ts: same behaviour. */
import type { ElementType, Key } from "react";
import { Fragment, jsx, jsxs } from "@/lib/i18n/jsx-runtime";

export { Fragment };
export type { JSX } from "react/jsx-runtime";

export function jsxDEV(type: ElementType, props: Record<string, unknown>, key: Key | undefined, isStatic: boolean) {
  return (isStatic ? jsxs : jsx)(type, props, key);
}