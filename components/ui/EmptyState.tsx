import type { ReactNode } from "react";
import { SearchX } from "lucide-react";

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <span aria-hidden className="tone-fill tone-violet grid size-16 place-items-center rounded-3xl">
        <SearchX className="size-8" />
      </span>
      <h2 className="section-title mt-3 text-ink">{title}</h2>
      {children && <div className="mt-1 max-w-md text-sm text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
