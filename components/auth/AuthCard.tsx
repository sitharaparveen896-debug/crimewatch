import type { ReactNode } from "react";
import { LogoMark } from "@/components/layout/Logo";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 w-full gap-4 px-2 py-4 sm:px-3 sm:py-6 lg:min-h-[38rem] lg:grid-cols-2">
      <div className="hero-card flex flex-col justify-center gap-5 rounded-3xl p-4 text-white sm:p-8 lg:p-12">
        <div className="flex items-center gap-4">
          <LogoMark light className="size-16 shrink-0 sm:size-24" />
          <p className="site-big-name min-w-0 font-display text-2xl font-extrabold tracking-tight sm:text-5xl lg:text-[2.5rem] xl:text-5xl">CrimeWatch Kochi</p>
        </div>
        <ul className="hidden list-disc space-y-2 pl-5 text-lg sm:block">
          <li>Your name and email are never shown to anyone.</li>
          <li>You post and comment under a random alias.</li>
          <li>All your reports and their review status in one place.</li>
        </ul>
      </div>
      <div className="card flex flex-col justify-center p-4 sm:p-8 lg:p-12">
        <h1 className="detail-title text-ink">{title}</h1>
        <p className="mt-2 mb-6 text-base text-muted">{subtitle}</p>
        {children}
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
