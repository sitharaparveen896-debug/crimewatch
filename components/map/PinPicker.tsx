"use client";

import dynamic from "next/dynamic";
import type { PinPickerProps } from "@/components/map/PinPickerInner";

// MapLibre needs the browser, so it is only loaded in the browser.
const Inner = dynamic<PinPickerProps>(() => import("@/components/map/PinPickerInner"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-full w-full animate-pulse bg-tint" />,
});

export function PinPicker(props: PinPickerProps) {
  return <Inner {...props} />;
}
