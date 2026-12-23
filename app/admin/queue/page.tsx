import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Copy, Flag, ImageIcon, UserRound } from "lucide-react";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { getQueue, parseQueueFilters, type QueueView } from "@/lib/queries/admin";
import { REPORT_STATUS_LABEL, REPORT_STATUSES, type ReportStatus } from "@/lib/constants";
import { relativeTime } from "@/lib/format";
import { CategoryChip } from "@/components/feed/CategoryChip";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { AutoRefresh } from "@/components/ui/AutoRefresh";
import { FLAG_LABEL, RiskBadge } from "@/components/admin/RiskBadge";

export const metadata: Metadata = { title: "Moderation queue" };

const VIEWS: { view: QueueView; label: string }[] = [
  { view: "open", label: "To review" },
  { view: "PUBLISHED", label: "Published" },
  { view: "REFERRED", label: "With police" },
  { view: "all", label: "All" },
];

export default async function QueuePage({ searchParams }: PageProps<"/admin/queue">) {
  const f = parseQueueFilters(await searchParams);
  await io(); // relative ages
  const [{ items, total }, categories, areas] = await Promise.all([
    getQueue(f),
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { slug: true, name: true } }),
    db.area.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true } }),
  ]);
  const qs = (view: QueueView) => {
    const p = new URLSearchParams({ view });
    if (f.category) p.set("category", f.category);
    if (f.area) p.set("area", f.area);
    if (f.q) p.set("q", f.q);
    return `/admin/queue?${p}`;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 py-6 sm:px-4">
      <AutoRefresh />
      <div>
        <h1 className="text-2xl font-bold text-ink">Reports</h1>
        <p className="text-sm text-muted">Nothing is public until you publish it.</p>
      </div>

      <nav aria-label="Report lists">
        <ul className="grid grid-cols-4 gap-1.5 sm:flex sm:gap-2">
          {VIEWS.map((v) => (
            <li key={v.view} className="flex">
              <Link
                href={qs(v.view)}
                aria-current={f.view === v.view ? "page" : undefined}
                className={`flex min-h-11 w-full items-center justify-center rounded-2xl px-1.5 text-center text-xs leading-tight font-semibold ring-1 sm:px-4 sm:text-sm ${f.view === v.view ? "bg-brand text-white ring-brand" : "bg-surface text-muted ring-edge hover:text-ink"}`}
              >
                {v.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <details className="card p-4" open={Boolean(f.q || f.category || f.area) || undefined}>
        <summary className="cursor-pointer text-sm font-semibold text-brand">Search and filter</summary>
      <form method="get" className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] lg:items-end">
        <label className="space-y-1">
          <span className="text-sm font-semibold text-ink">Search</span>
          <input name="q" defaultValue={f.q} className="input" placeholder="Title, text or tracking code" />
        </label>
        <label className="space-y-1">
          <span className="text-sm font-semibold text-ink">Status</span>
          <select name="view" defaultValue={f.view} className="input">
            <option value="open">To review</option>
            <option value="flagged">Flagged by readers</option>
            {REPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {REPORT_STATUS_LABEL[s]}
              </option>
            ))}
            <option value="all">All</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-sm font-semibold text-ink">Category</span>
          <select name="category" defaultValue={f.category} className="input">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-sm font-semibold text-ink">Area</span>
          <select name="area" defaultValue={f.area} className="input">
            <option value="">All areas</option>
            {areas.map((a) => (
              <option key={a.slug} value={a.slug}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary">
          Show
        </button>
      </form>
      </details>

      <p className="text-sm text-muted" aria-live="polite">
        {total} report{total === 1 ? "" : "s"}
        {total > items.length && ` (showing ${items.length})`}
      </p>

      {items.length === 0 ? (
        <EmptyState title="Nothing here">{f.view === "open" ? "The queue is clear. New reports appear here as they arrive." : "No reports match these filters."}</EmptyState>
      ) : (
        <ul className="space-y-3">
          {items.map((r) => (
            <li key={r.id}>
              <Link href={`/admin/queue/${r.id}`} className="card block space-y-2 p-4 transition-colors hover:bg-tint focus-visible:bg-tint">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="min-w-0 font-semibold text-ink">{r.title}</h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {r.escalated && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger-ink ring-1 ring-danger/50">
                        <AlertTriangle aria-hidden className="size-3" /> Escalated
                      </span>
                    )}
                    {r.ai && r.ai.riskLevel !== "low" && <RiskBadge level={r.ai.riskLevel} />}
                    <StatusBadge status={r.status as ReportStatus} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
                  <CategoryChip name={r.category.name} colour={r.category.colour} icon={r.category.icon} />
                  <span>{r.area.name}</span>
                  <time dateTime={r.createdAt}>{relativeTime(r.createdAt)}</time>
                  <span className="inline-flex items-center gap-1">
                    <UserRound aria-hidden className="size-3.5" /> {r.anonymous ? "Anonymous" : "Linked account"}
                  </span>
                  {r.hasImage && (
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon aria-hidden className="size-3.5" /> Image
                    </span>
                  )}
                </div>
                {r.ai ? (
                  <div className="space-y-1.5">
                    <p className="line-clamp-2 text-sm text-muted">
                      {r.ai.summary}
                    </p>
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {r.ai.flagTypes.map((t) => (
                        <span key={t} className="rounded-full bg-danger/10 px-2 py-0.5 font-semibold text-danger-ink ring-1 ring-danger/40">
                          {FLAG_LABEL[t] ?? t}
                        </span>
                      ))}
                      {r.ai.duplicates > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-800 ring-1 ring-sky-500/30">
                          <Copy aria-hidden className="size-3" /> {r.ai.duplicates} possible duplicate{r.ai.duplicates === 1 ? "" : "s"}
                        </span>
                      )}
                      {r.openFlags > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 font-semibold text-danger-ink ring-1 ring-danger/40">
                          <Flag aria-hidden className="size-3" /> {r.openFlags} open flag{r.openFlags === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>
                  </div>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
