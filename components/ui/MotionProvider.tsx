"use client";

import type { ReactNode } from "react";
import { LazyMotion, MotionConfig } from "motion/react";

// Loaded after the page, so animations never delay the first view.
const features = () => import("@/components/ui/motion-features").then((mod) => mod.default);

/** Motion (Framer Motion) setup. Follows the device's reduced-motion setting. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
