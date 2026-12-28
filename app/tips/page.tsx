import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getTipsLibrary } from "@/lib/queries/tips";
import { PageHero } from "@/components/layout/PageHero";
import { CategoryChip } from "@/components/feed/CategoryChip";

export const metadata: Metadata = {
  title: "Safety tips",
  description: "Practical safety tips for Kochi residents, grouped by concern type: theft, harassment, cybercrime, traffic safety and more.",
};

async function Library() {
  const { categories, general } = await getTipsLibrary();
  return (
    <div className="space-y-6">
      <nav aria-label="Tip topics" className="card p-3">
        <h2 className="card-title mb-2 text-ink">Jump to a topic</h2>
        <ul className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <li key={c.slug}>
              <a href={`#${c.slug}`} className="inline-flex min-h-11 items-center rounded-full hover:opacity-90">
                <CategoryChip name={c.name} colour={c.colour} icon={c.icon} />
              </a>
            </li>
          ))}
          {general.length > 0 && (
            <li>
              <a href="#general" className="group inline-flex min-h-11 items-center rounded-full">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-tint px-2.5 py-1 text-xs font-semibold text-ink ring-1 ring-edge group-hover:ring-brand/50">
                  <ShieldCheck aria-hidden className="size-3.5 text-brand" /> General safety
                </span>
              </a>
            </li>
          )}
        </ul>
      </nav>

      {general.length > 0 && (
        <section id="general" aria-labelledby="general-h" className="scroll-mt-24 space-y-3">
          <h2 id="general-h" className="section-title flex items-center gap-2 text-ink">
            <ShieldCheck aria-hidden className="size-5 text-brand" /> General safety
          </h2>
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {general.map((t) => (
              <li key={t.id} className="card p-3">
                <h3 className="card-title text-ink">{t.title}</h3>
                <p className="mt-1 text-sm text-muted">{t.body}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {categories.map((c) => (
        <section key={c.slug} id={c.slug} aria-labelledby={`${c.slug}-h`} className="scroll-mt-24 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={`${c.slug}-h`} className="section-title text-ink">
              {c.name}
            </h2>
            <Link href={`/?category=${c.slug}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">
              Reviewed {c.name.toLowerCase()} reports
            </Link>
          </div>
          <p className="rounded-2xl px-3 py-3 text-base font-medium text-white" style={{ backgroundColor: c.colour }}>
            {c.safetyTip}
          </p>
          {c.tips.length > 0 && (
            <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {c.tips.map((t) => (
                <li key={t.id} className="rounded-3xl p-3" style={{ backgroundColor: `color-mix(in srgb, ${c.colour} 16%, white)` }}>
                  <h3 className="card-title text-ink">{t.title}</h3>
                  <p className="mt-1 text-sm text-muted">{t.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

export default function TipsPage() {
  return (
    <div className="w-full space-y-4 px-2 py-4 sm:px-3 sm:py-6">
      <PageHero title="Safety tips" tone="cyan">
        Practical advice kept up to date by the moderation team. In an emergency call <a href="tel:112" className="font-bold text-white underline">112</a>; for online fraud call{" "}
        <a href="tel:1930" className="font-bold text-white underline">1930</a> as soon as possible.
      </PageHero>
      <Suspense fallback={<div aria-busy="true" aria-label="Loading tips" className="h-96 animate-pulse rounded-2xl bg-tint" />}>
        <Library />
      </Suspense>
    </div>
  );
}
