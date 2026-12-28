"use client";

import { Fragment } from "react";
import * as m from "motion/react-m";

const TONES = ["tone-violet", "tone-pink", "tone-blue"];

/**
 * Tracking code as three coloured blocks. The dashes are real text, so
 * selecting or reading it out still gives the exact code (CW-ABCD-1234).
 */
export function TrackingCode({ code, size = "sm" }: { code: string; size?: "sm" | "lg" }) {
  const lg = size === "lg";
  return (
    <span className={`inline-block font-display font-extrabold whitespace-nowrap tabular-nums select-all ${lg ? "text-[1.375rem] leading-none sm:text-2xl" : "text-sm leading-none"}`}>
      {code.split("-").map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <span className={`text-muted ${lg ? "mx-0.5" : "mx-px"}`}>-</span>}
          <m.span
            animate={lg ? { y: [10, -4, 0], scale: [0.9, 1.04, 1] } : undefined}
            transition={{ duration: 0.5, delay: i * 0.09, ease: [0.16, 1, 0.3, 1] }}
            className={`tone-fill inline-block ${TONES[i % TONES.length]} ${lg ? "rounded-xl px-2 py-2.5 tracking-wide min-[360px]:px-2.5" : "rounded-lg px-2 py-1.5 tracking-wide"}`}
          >
            {part}
          </m.span>
        </Fragment>
      ))}
    </span>
  );
}
