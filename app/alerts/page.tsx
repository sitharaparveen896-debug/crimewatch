import { Select } from "@/components/ui/Select";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Phone } from "lucide-react";
import { db } from "@/lib/db";
import { getActiveAlerts } from "@/lib/queries/alerts";
import { getTipsLibrary } from "@/lib/queries/tips";
import { EMERGENCY_NUMBERS } from "@/lib/constants";
import { PageHero } from "@/components/layout/PageHero";
import { AlertCard } from "@/components/feed/AlertBanner";
import { CategoryChip } from "@/components/feed/CategoryChip";
import { EmptyState } from "@/components/ui/EmptyState";
import { NearbyToggle } from "@/components/nearby/NearbyToggle";
import { PushToggle } from "@/components/push/PushToggle";

export const metadata: Metadata = {
  title: "Alerts and safety tips",
  description: "Active safety alerts for Kochi neighbourhoods and practical safety tips by concern type.",
};

async function AlertsSection({ searchParams }: { searchParams: PageProps<"/alerts">["searchParams"] }) {
  const raw = (await searchParams).area;
  const slug = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  const areas = await db.area.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, slug: true } });
  const area = areas.find((a) => a.slug === slug) ?? null;
  const alerts = await getActiveAlerts({ areaId: area?.id, limit: 50 });
  const cityWide = alerts.filter((a) => !a.area);
  const local = alerts.filter((a) => a.area);

  return (
    <div className="space-y-4">
      <form method="get" action="/alerts" className="card grid grid-cols-1 gap-3 p-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="min-w-0">
          <label htmlFor="alerts-area" className="label">
            Area
          </label>
          <Select id="alerts-area" name="area" defaultValue={area?.slug ?? ""} options={[{ value: "", label: "All areas" }, ...areas.map((a) => ({ value: a.slug, label: a.name }))]} />
        </div>
        <button type="submit" className="btn btn-primary">
          Show alerts
        </button>
      </form>

      {alerts.length === 0 ? (
        <EmptyState title="No active alerts" action={<Link href="/tips" className="btn btn-secondary">Browse safety tips</Link>}>
          {area ? `There are no active alerts for ${area.name} or the whole city right now.` : "There are no active safety alerts right now."} Alerts disappear automatically when they expire.
        </EmptyState>
      ) : (
        <>
          {cityWide.length > 0 && (
            <section aria-labelledby="city-h" className="space-y-2">
              <h2 id="city-h" className="section-title text-ink">
                City-wide ({cityWide.length})
              </h2>
              <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {cityWide.map((a) => (
                  <li key={a.id}>
                    <AlertCard alert={a} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {local.length > 0 && (
            <section aria-labelledby="local-h" className="space-y-2">
              <h2 id="local-h" className="section-title text-ink">
                {area ? area.name : "Neighbourhoods"} ({local.length})
              </h2>
              <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {local.map((a) => (
                  <li key={a.id} className="space-y-1">
                    <AlertCard alert={a} />
                    {a.area && (
                      <Link href={`/areas/${a.area.slug}`} className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-brand hover:underline">
                        {a.area.name} area page
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

async function TipsPreview() {
  const { categories } = await getTipsLibrary();
  return (
    <section aria-labelledby="tips-h" className="card space-y-3 p-3">
      <h2 id="tips-h" className="card-title flex items-center gap-2 text-ink">
        <BookOpen aria-hidden className="size-4 text-brand" /> Safety tips by topic
      </h2>
      <ul className="flex flex-wrap gap-2">
        {categories.map((c) => (
          <li key={c.slug}>
            <Link href={`/tips#${c.slug}`} className="inline-flex min-h-11 items-center rounded-full hover:opacity-90">
              <CategoryChip name={c.name} colour={c.colour} icon={c.icon} />
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/tips" className="btn btn-secondary w-full">
        Open the safety-tips library
      </Link>
    </section>
  );
}

function Emergency() {
  return (
    <section aria-labelledby="em-h" className="card space-y-2 p-3">
      <h2 id="em-h" className="card-title flex items-center gap-2 text-ink">
        <Phone aria-hidden className="size-4 text-danger-ink" /> In an emergency
      </h2>
      <ul className="space-y-1">
        {EMERGENCY_NUMBERS.map((e) => (
          <li key={e.number}>
            <a href={`tel:${e.number}`} className="flex min-h-11 items-center justify-between rounded-xl bg-tint px-3 ring-1 ring-edge hover:ring-danger/50">
              <span className="text-sm text-muted">{e.label}</span>
              <span className="font-bold text-danger-ink">{e.number}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs text-faint">This site is not monitored around the clock. Call for help directly when someone is in danger.</p>
    </section>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading alerts" className="space-y-4">
      <div className="h-24 animate-pulse rounded-2xl bg-tint" />
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        <div className="h-32 animate-pulse rounded-2xl bg-tint" />
        <div className="h-32 animate-pulse rounded-2xl bg-tint" />
      </div>
    </div>
  );
}

export default function AlertsPage({ searchParams }: PageProps<"/alerts">) {
  return (
    <div className="w-full space-y-4 px-2 py-4 sm:px-3 sm:py-6">
      <PageHero title="Alerts and safety tips" tone="orange">
        Advisories published by the moderation team for the whole city or a single neighbourhood. They are awareness notices, not police orders.
      </PageHero>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Suspense fallback={<Skeleton />}>
          <AlertsSection searchParams={searchParams} />
        </Suspense>
        <aside aria-label="Help and tips" className="min-w-0 space-y-4">
          <PushToggle />
          <NearbyToggle />
          <Emergency />
          <Suspense fallback={<div className="h-48 animate-pulse rounded-2xl bg-tint" />}>
            <TipsPreview />
          </Suspense>
        </aside>
      </div>
    </div>
  );
}
