"use client";

import type { ReactNode, Ref } from "react";
import * as m from "motion/react-m";
import { AlertTriangle } from "lucide-react";

/** Form-level error: what went wrong, in a card that is hard to miss. */
export function FormAlert({ id, title = "Please check this", children, className = "", ref }: { id?: string; title?: string; children: ReactNode; className?: string; ref?: Ref<HTMLDivElement> }) {
  return (
    <m.div
      ref={ref}
      id={id}
      role="alert"
      tabIndex={-1}
      animate={{ x: [0, -8, 6, -3, 0] }}
      transition={{ duration: 0.4 }}
      className={`flex items-start gap-3 rounded-2xl bg-linear-to-r from-[#ffe1e4] to-[#ffeede] p-3 text-left ring-1 ring-danger/35 ${className}`}
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger text-white">
        <AlertTriangle className="size-5" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-display font-bold text-danger-ink">{title}</p>
        <p className="text-ink">{children}</p>
      </div>
    </m.div>
  );
}
