"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { AlertCircle, HeartHandshake, ShieldCheck, type LucideIcon } from "lucide-react";
import { REACTION_LABEL, REACTION_TYPES, type ReactionType } from "@/lib/constants";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/components/ui/Toast";

const ICON: Record<ReactionType, LucideIcon> = { CONCERNED: AlertCircle, HELPFUL: HeartHandshake, STAY_SAFE: ShieldCheck };

const TONE: Record<ReactionType, string> = { CONCERNED: "tone-orange", HELPFUL: "tone-pink", STAY_SAFE: "tone-teal" };

interface Props {
  reportId: string;
  initialCounts: Record<ReactionType, number>;
  initialMine: ReactionType | null;
}

/** One reaction per user per post; tap again to remove (FR-17). Guests are prompted to log in. */
export function ReactionBar({ reportId, initialCounts, initialMine }: Props) {
  const [counts, setCounts] = useState(initialCounts);
  const [mine, setMine] = useState(initialMine);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const pathname = usePathname();

  async function react(type: ReactionType) {
    if (busy) return;
    setBusy(true);
    // Optimistic update
    const prev = { counts, mine };
    const next = { ...counts };
    if (mine) next[mine] = Math.max(0, next[mine] - 1);
    if (mine !== type) next[type] += 1;
    setCounts(next);
    setMine(mine === type ? null : type);

    const res = await apiFetch<{ counts: Record<ReactionType, number>; mine: ReactionType | null }>(`/api/reports/${reportId}/reactions`, {
      method: "POST",
      json: { type },
    });
    setBusy(false);
    if (res.ok) {
      setCounts(res.data.counts);
      setMine(res.data.mine);
      return;
    }
    setCounts(prev.counts);
    setMine(prev.mine);
    if (res.error.status === 401) toast("Log in to react to posts.", "info", { label: "Log in", href: `/login?next=${encodeURIComponent(pathname)}` });
    else toast(res.error.error, "error");
  }

  return (
    <div role="group" aria-label="Reactions" className="flex max-w-md flex-wrap gap-1.5">
      {REACTION_TYPES.map((t) => {
        const Icon = ICON[t];
        const active = mine === t;
        return (
          <button
            key={t}
            type="button"
            onClick={() => react(t)}
            aria-pressed={active}
            aria-label={`${REACTION_LABEL[t]}: ${counts[t]}${active ? " (your reaction)" : ""}`}
            className={`${TONE[t]} grid min-h-14 min-w-min flex-1 content-center justify-items-center gap-0.5 rounded-xl px-1 py-1.5 text-xs leading-tight font-semibold transition-colors ${
              active ? "tone-fill" : "tile tone-ink"
            }`}
          >
            <span aria-hidden className="flex items-center gap-1.5 text-base font-bold tabular-nums">
              <Icon className="size-[18px]" /> {counts[t]}
            </span>
            <span>{REACTION_LABEL[t]}</span>
          </button>
        );
      })}
    </div>
  );
}
