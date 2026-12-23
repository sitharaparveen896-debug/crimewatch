import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { ArrowRight } from "lucide-react";
import { getAdminStats, getAuditLog, getQueue } from "@/lib/queries/admin";
import { claudeConfigured } from "@/lib/ai/claude";
import { relativeTime } from "@/lib/format";
import { REPORT_STATUS_LABEL, type ReportStatus } from "@/lib/constants";
import { RiskBadge } from "@/components/admin/RiskBadge";
import { AutoRefresh } from "@/components/ui/AutoRefresh";

export const metadata: Metadata = { title: "Admin dashboard" };

function Bars({ rows, empty }: { rows: { name: string; count: number; colour?: string; href?: string }[]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
          {r.href ? (
            <Link href={r.href} className="truncate text-ink hover:underline">
              {r.name}
            </Link>
          ) : (
            <span className="truncate text-ink">{r.name}</span>
          )}
          <span aria-hidden className="h-2.5 overflow-hidden rounded-full bg-tint">
            <span className="block h-full rounded-full" style={{ width: `${(r.count / max) * 100}%`, backgroundColor: r.colour ?? "#0f665c" }} />
          </span>
          <span className="text-right font-semibold text-ink tabular-nums">{r.count}</span>
        </li>
      ))}
    </ul>
  );
}

function Loading({ className }: { className: string }) {
  return <div aria-hidden className={`animate-pulse rounded-2xl bg-tint ${className}`} />;
}

/** The reports themselves, so a new one is visible without opening the queue. */
async function ReportsToReview() {
  await io(); // relative ages
  const { items, total } = await getQueue({ view: "open", category: "", area: "", q: "" });
  return (
    <section aria-labelledby="to-review" className="card space-y-3 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="to-review" className="font-bold text-ink">
          Reports to review <span className="text-sm font-normal text-faint">({total})</span>
        </h2>
        <Link href="/admin/queue" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">
          See all
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted">No reports are waiting. New ones appear here as they arrive.</p>
      ) : (
        <ul className="divide-y divide-edge">
          {items.slice(0, 5).map((r) => (
            <li key={r.id}>
              <Link href={`/admin/queue/${r.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-tint">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{r.title}</span>
                  <span className="block text-xs text-muted">
                    {r.category.name}, {r.area.name}. {r.anonymous ? "Anonymous" : "Linked account"}, {relativeTime(r.createdAt)}. {REPORT_STATUS_LABEL[r.status as ReportStatus]}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {r.ai && <RiskBadge level={r.ai.riskLevel} />}
                  <ArrowRight aria-hidden className="size-4 text-faint" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function Stats() {
  const s = await getAdminStats();
  const tiles: { label: string; value: number; href: string; tone?: "alert" | "accent"; hint?: string }[] = [
    { label: "Awaiting review", value: s.pending, href: "/admin/queue?view=PENDING", tone: "accent", hint: `${s.highRisk} high-risk open` },
    { label: "In review", value: s.inReview, href: "/admin/queue?view=IN_REVIEW", hint: `${s.escalated} escalated` },
    { label: "Changes requested", value: s.changes, href: "/admin/queue?view=CHANGES_REQUESTED" },
    { label: "Open flags", value: s.openFlags, href: "/admin/flags", tone: s.openFlags ? "alert" : undefined, hint: `${s.flaggedComments} on comments · ${s.pendingComments} comments held` },
    { label: "Published this week", value: s.publishedWeek, href: "/admin/queue?view=PUBLISHED" },
    { label: "Rejected this week", value: s.rejectedWeek, href: "/admin/queue?view=REJECTED" },
    { label: "Submitted this week", value: s.submittedWeek, href: "/admin/queue?view=all" },
    { label: "Open police referrals", value: s.openReferrals, href: "/admin/queue?view=REFERRED" },
  ];

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            className={`card block p-4 transition-colors hover:bg-tint ${t.tone === "alert" ? "ring-danger/50" : t.tone === "accent" ? "ring-brand/40" : ""}`}
          >
            <dt className="text-sm text-muted">{t.label}</dt>
            <dd className={`text-3xl font-bold tabular-nums ${t.tone === "alert" ? "text-danger-ink" : t.tone === "accent" ? "text-brand" : "text-ink"}`}>{t.value}</dd>
            {t.hint && <dd className="mt-0.5 text-xs text-faint">{t.hint}</dd>}
          </Link>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="by-cat" className="card space-y-3 p-4 sm:p-5">
          <h2 id="by-cat" className="font-bold text-ink">
            Reports by category <span className="text-sm font-normal text-faint">(submitted, last 30 days)</span>
          </h2>
          <Bars rows={s.byCategory} empty="No reports in the last 30 days." />
        </section>
        <section aria-labelledby="by-area" className="card space-y-3 p-4 sm:p-5">
          <h2 id="by-area" className="font-bold text-ink">
            Reports by area <span className="text-sm font-normal text-faint">(submitted, last 30 days)</span>
          </h2>
          <Bars rows={s.byArea.slice(0, 10).map((a) => ({ ...a, href: `/admin/queue?view=all&area=${a.slug}` }))} empty="No reports in the last 30 days." />
        </section>
      </div>
    </>
  );
}

async function RecentActivity() {
  await io(); // relative ages
  const recent = await getAuditLog({ page: 1, action: "", targetType: "" });
  return (
      <section aria-labelledby="recent" className="card space-y-3 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="recent" className="font-bold text-ink">
            Recent activity
          </h2>
          <Link href="/admin/audit" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">
            Full audit log
          </Link>
        </div>
        <ul className="divide-y divide-edge">
          {recent.rows.slice(0, 8).map((r) => (
            <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2 text-sm">
              <span className="min-w-0">
                <span className="font-semibold text-ink">{r.action.replaceAll("_", " ").toLowerCase()}</span> <span className="text-muted">by {r.actor}</span>
              </span>
              <time dateTime={r.createdAt} className="text-xs whitespace-nowrap text-faint">
                {relativeTime(r.createdAt)}
              </time>
            </li>
          ))}
        </ul>
      </section>
  );
}

/** Each block streams in on its own, so the page opens without waiting for every count. */
export default function AdminPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-3 py-6 sm:px-4">
      <AutoRefresh />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Admin dashboard</h1>
          <p className="text-sm text-muted">
            AI triage: <strong className="text-ink">{claudeConfigured() ? "Claude (with local checks)" : "Local analysis (no API key set)"}</strong>. AI only advises; every decision is yours.
          </p>
        </div>
        <Link href="/admin/queue" className="btn btn-primary">
          Open moderation queue <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <Suspense fallback={<Loading className="h-48" />}>
        <ReportsToReview />
      </Suspense>
      <Suspense fallback={<Loading className="h-64" />}>
        <Stats />
      </Suspense>
      <Suspense fallback={<Loading className="h-48" />}>
        <RecentActivity />
      </Suspense>
    </div>
  );
}
