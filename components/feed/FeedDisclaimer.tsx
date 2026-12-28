import type { ReactNode } from "react";
import { Info } from "lucide-react";

/** Clear-labelling disclaimer (SRS Section 9, rule 8). */
export function FeedDisclaimer({ children }: { children?: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs text-muted">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
      <span>
        {children ??
          "Posts are community concerns reviewed by moderators for awareness. They are not verified facts, official findings or accusations against anyone."}
      </span>
    </p>
  );
}
