"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { AlertCircle, HeartHandshake, ShieldCheck, type LucideIcon } from "lucide-react";
import { REACTION_LABEL, REACTION_TYPES, type ReactionType } from "@/lib/constants";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/components/ui/Toast";

const ICON: Record<ReactionType, LucideIcon> = { CONCERNED: AlertCircle, HELPFUL: HeartHandshake, STAY_SAFE: ShieldCheck };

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
    <div role="group" aria-label="Reactions" className="flex flex-wrap gap-1">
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
            className={`inline-flex min-h-11 items-center gap-1 rounded-full px-1.5 text-xs font-semibold min-[400px]:gap-1.5 min-[400px]:px-2.5 ring-1 transition-colors ${
              active ? "bg-brand text-white ring-brand" : "bg-tint text-muted ring-transparent hover:bg-tint-hover hover:text-ink"
            }`}
          >
            <Icon aria-hidden className="size-4" />
            <span>{REACTION_LABEL[t]}</span>
            <span aria-hidden className={active ? "text-white/85" : "text-faint"}>
              {counts[t]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
