import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { io } from "next/cache";
import { getPoliceOverview, listReferrals, POLICE_FILTERS, type PoliceFilter } from "@/lib/queries/police";
import { POLICE_STATUS_LABEL, type PoliceStatus } from "@/lib/constants";
import { formatDate, relativeTime } from "@/lib/format";
import { CategoryChip } from "@/components/feed/CategoryChip";
import { EmptyState } from "@/components/ui/EmptyState";
import { AutoRefresh } from "@/components/ui/AutoRefresh";

export const metadata: Metadata = { title: "Police referrals" };

const FILTER_LABEL: Record<PoliceFilter, string> = { open: "Open", RECEIVED: "Received", UNDER_REVIEW: "Under review", CLOSED: "Closed", all: "All" };

export default async function PolicePage({ searchParams }: PageProps<"/police">) {
  const raw = (await searchParams).status;
  const s = (Array.isArray(raw) ? raw[0] : raw) ?? "open";
  const filter = ((POLICE_FILTERS as readonly string[]).includes(s) ? s : "open") as PoliceFilter;
  await io();
  const [referrals, overview] = await Promise.all([listReferrals(filter), getPoliceOverview()]);

  return (
    <div className="w-full space-y-4 px-2 py-6 sm:px-3">
      <AutoRefresh />
      <div>
        <h1 className="page-title text-ink">Referred reports</h1>
        <p className="flex items-start gap-2 text-sm text-muted">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
          Moderator-reviewed community reports shared with authorised police personnel. Read-only. Reporter identities are never shown. Content is unverified community information, not
          evidence.
        </p>
      </div>
      <Link href="/sos" className="btn min-h-14 w-full bg-[#d3121f] text-lg text-white hover:bg-[#a50d18] sm:w-auto">
        SOS alerts
      </Link>
      {overview.awaitingReview > 0 && (
        <p className="rounded-xl bg-tint px-3 py-2 text-sm text-ink ring-1 ring-edge">
          <strong>{overview.awaitingReview}</strong> new report{overview.awaitingReview === 1 ? " is" : "s are"} waiting for a moderator. A report appears here once a moderator refers it.
        </p>
      )}
      <nav aria-label="Filter referrals">
        <ul className="flex flex-wrap gap-2">
          {(["open", "CLOSED", "all"] as const).map((f) => (
            <li key={f} className="flex min-w-min flex-1 sm:flex-none">
              <Link
                href={`/police?status=${f}`}
                aria-current={f === filter ? "page" : undefined}
                className={`flex min-h-11 w-full items-center justify-center rounded-2xl px-4 text-sm font-semibold ring-1 ${f === filter ? "bg-brand text-white ring-brand" : "bg-surface text-muted ring-edge hover:text-ink"}`}
              >
                {FILTER_LABEL[f]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {referrals.length === 0 ? (
        <EmptyState title="No referrals here">Reports appear here when a moderator refers them.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {referrals.map((r) => (
            <li key={r.id}>
              <Link href={`/police/${r.id}`} className="card block space-y-2 p-3 transition-colors hover:bg-tint">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="card-title min-w-0 text-ink">{r.report.title}</h2>
                  <span className="rounded-full bg-tint px-2.5 py-0.5 text-xs font-semibold text-ink ring-1 ring-edge-strong">{POLICE_STATUS_LABEL[r.policeStatus as PoliceStatus] ?? r.policeStatus}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <CategoryChip name={r.report.category.name} colour={r.report.category.colour} icon={r.report.category.icon} />
                  <span>{r.report.area.name}</span>
                  <span>Observed {r.report.observedAt ? formatDate(r.report.observedAt, true) : "time not given"}</span>
                  <span>Referred {relativeTime(r.referredAt)}</span>
                </div>
                <p className="line-clamp-2 text-sm text-muted">{r.report.publishedSummary ?? r.report.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {overview.published.length > 0 && (
        <section aria-labelledby="public-h" className="card space-y-3 p-3 sm:p-5">
          <h2 id="public-h" className="card-title text-ink">
            Recently published reports
          </h2>
          <ul className="divide-y divide-edge">
            {overview.published.map((p) => (
              <li key={p.id}>
                <Link href={`/posts/${p.id}`} className="-mx-2 block space-y-1.5 rounded-xl px-2 py-3 hover:bg-tint">
                  <span className="block text-sm font-semibold text-ink">{p.title}</span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <CategoryChip name={p.category.name} colour={p.category.colour} icon={p.category.icon} />
                    <span>{p.area.name}</span>
                    {p.publishedAt && <span>Published {relativeTime(p.publishedAt.toISOString())}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
