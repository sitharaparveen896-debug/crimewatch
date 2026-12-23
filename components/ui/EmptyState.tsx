import type { ReactNode } from "react";
import { SearchX } from "lucide-react";

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <SearchX aria-hidden className="size-10 text-faint" />
      <h2 className="mt-3 text-lg font-semibold text-ink">{title}</h2>
      {children && <div className="mt-1 max-w-md text-sm text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
