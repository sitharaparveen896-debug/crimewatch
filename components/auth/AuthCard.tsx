import type { ReactNode } from "react";
import { LogoMark } from "@/components/layout/Logo";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-lg px-2 py-8 sm:py-12">
      <div className="card overflow-hidden">
        <div className="hero-card px-3 py-4 sm:px-6">
          <span className="grid size-14 place-items-center rounded-2xl bg-white">
            <LogoMark className="size-11" />
          </span>
        </div>
        <div className="p-3 sm:p-6">
        <h1 className="detail-title text-ink">{title}</h1>
        <p className="mt-1 mb-6 text-sm text-muted">{subtitle}</p>
        {children}
        </div>
      </div>
    </div>
  );
}

export function FormSkeleton() {
  return (
    <div aria-hidden className="space-y-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-11 animate-pulse rounded-xl bg-tint" />
      ))}
    </div>
  );
}
