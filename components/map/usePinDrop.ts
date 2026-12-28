"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatPin, nearestArea, PIN_HANDOFF_KEY, roundPin, type Pin } from "@/lib/pin";

/** Dropping a pin on a map and carrying it over to the report form. Used by the home map and the full map. */
export function usePinDrop<A extends { name: string; lat: number; lng: number }>(areas: A[]) {
  const router = useRouter();
  const [placing, setPlacing] = useState(false);
  const [draft, setDraft] = useState<Pin | null>(null);
  const area = draft && nearestArea(areas, draft);

  return {
    placing,
    draft,
    canReport: !!area,
    message: !draft
      ? "Drag the pin to where you noticed the concern, or tap the map."
      : area
        ? `Pin placed near ${area.name}. Drag it to move it.`
        : "That spot is outside Kochi. Drag the pin closer.",
    start: () => setPlacing(true),
    stop: () => {
      setPlacing(false);
      setDraft(null);
    },
    place: (pin: Pin) => setDraft(roundPin(pin)),
    report: () => {
      if (!draft) return;
      try {
        sessionStorage.setItem(PIN_HANDOFF_KEY, formatPin(draft));
      } catch {
        /* storage blocked: the pin can be placed again in the form */
      }
      router.push("/report");
    },
  };
}
