"use client";

import dynamic from "next/dynamic";
import { useWalk } from "@/components/walk/walk-store";

const WalkEngine = dynamic(() => import("@/components/walk/WalkEngine"), { ssr: false });

/** On every page: keeps a started walk going. Loads nothing more when there is no walk. */
export function WalkKeeper() {
  return useWalk() ? <WalkEngine /> : null;
}
