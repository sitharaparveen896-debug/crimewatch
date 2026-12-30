import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BellRing, ShieldCheck, Sparkles } from "lucide-react";
import { io } from "next/cache";
import { after } from "next/server";
import { readSafetyText, refreshSafetyText } from "@/lib/ai/safety";
import { claudeConfigured } from "@/lib/ai/claude";
import { getCurrentUser } from "@/lib/auth";
import { getConcernThresholds } from "@/lib/concern";
import { getAreaDetail, MAP_WINDOWS, parseMapFilters } from "@/lib/queries/areas";
import { getFeed, parseFeedFilters } from "@/lib/queries/feed";
import { getSafetyScores } from "@/lib/queries/safety";
import { CONCERN_META } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { AskAboutArea } from "@/components/assistant/AskAboutArea";
import { AreaMiniMap } from "@/components/map/AreaMiniMap";
import { ConcernBadge, ConcernLegend } from "@/components/map/ConcernBadge";
import { CategoryIcon } from "@/components/feed/CategoryIcon";
import { AlertCard } from "@/components/feed/AlertBanner";
import { PostCard } from "@/components/feed/PostCard";
import { SafetyScoreCard } from "@/components/safety/SafetyScoreCard";
import { ScoreRules } from "@/components/safety/ScoreRules";
import { AutoRefresh } from "@/components/ui/AutoRefresh";
import { EmptyState } from "@/components/ui/EmptyState";

export const metadata: Metadata = { title: "Area safety overview" };

async function AreaOverview({ params, searchParams }: { params: PageProps<"/areas/[slug]">["params"]; searchParams: PageProps<"/areas/[slug]">["searchParams"] }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  await io(); // relative times on post cards
  const { windowDays: defaultWindow } = await getConcernThresholds();
  const detail = await getAreaDetail(slug, parseMapFilters({ window: sp.window }, defaultWindow));
  if (!detail) notFound();
  const { area, filters } = detail;
  const user = await getCurrentUser();
  const feed = await getFeed(parseFeedFilters({ area: area.slug }), user?.id ?? null);
  const safety = (await getSafetyScores()).find((s) => s.slug === area.slug);
  const ai = safety ? await readSafetyText(safety) : null;
  // Nobody waits for the AI text: it is there when the page refreshes itself.
  if (safety && !ai && claudeConfigured()) after(() => refreshSafetyText(safety));
  const max = Math.max(1, ...area.categoryCounts.map((c) => c.count));

  return (
    <div className="space-y-5">
      <AutoRefresh />
      <header className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="hero-card tone-blue min-w-0 space-y-3 rounded-3xl p-4 text-white shadow-card sm:p-6">
          <h1 className="detail-title">{area.name}</h1>
          <p>{area.description}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white">
              <ConcernBadge level={area.level} size="md" />
            </span>
            <span className="text-sm">
              {area.count} reviewed report{area.count === 1 ? "" : "s"} in the last {filters.windowDays} days
            </span>
          </div>
          <nav aria-label="Time period" className="flex flex-wrap gap-2 pt-1">
            {MAP_WINDOWS.map((w) => (
              <Link
                key={w}
                href={`/areas/${area.slug}?window=${w}`}
                aria-current={w === filters.windowDays ? "page" : undefined}
                className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold ring-1 ${
                  w === filters.windowDays ? "bg-white text-(--tone-deep) ring-white" : "bg-black/15 text-white ring-white/50 hover:bg-black/25"
                }`}
              >
                {w} days
              </Link>
            ))}
          </nav>
        </div>
        <div className="card h-64 overflow-hidden lg:h-auto lg:min-h-64">
          <AreaMiniMap lat={area.lat} lng={area.lng} radius={area.radius} label={area.name} colour={CONCERN_META[area.level].colour} />
        </div>
      </header>

      {safety && <SafetyScoreCard safety={safety} ai={ai} general={detail.generalTips.slice(0, 3).map((t) => t.body)} />}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          <section aria-labelledby="mix-heading" className="card space-y-3 p-3 sm:p-5">
            <h2 id="mix-heading" className="section-title text-ink">
              What people reported
            </h2>
            {area.categoryCounts.length === 0 ? (
              <p className="text-sm text-muted">No reviewed reports from {area.name} in the last {filters.windowDays} days.</p>
            ) : (
              <ul className="space-y-2.5">
                {area.categoryCounts.map((c) => (
                  <li key={c.slug} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2 text-ink">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full text-white" style={{ backgroundColor: c.colour }}>
                        <CategoryIcon icon={c.icon} className="size-3.5" />
                      </span>
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span aria-hidden className="h-2.5 overflow-hidden rounded-full bg-tint">
                      <span className="block h-full rounded-full" style={{ width: `${(c.count / max) * 100}%`, backgroundColor: c.colour }} />
                    </span>
                    <span className="text-right font-semibold text-ink tabular-nums">{c.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {detail.insight && (
            <section aria-labelledby="insight-heading" className="card space-y-3 p-3 sm:p-5">
              <h2 id="insight-heading" className="section-title flex items-center gap-2 text-ink">
                <Sparkles aria-hidden className="size-5 text-brand" /> Patterns noticed
              </h2>
              <p className="text-xs text-faint">AI-assisted summary of reviewed reports, approved by a moderator on {formatDate(detail.insight.approvedAt)}. Not official findings.</p>
              {detail.insight.patterns.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted marker:text-brand">
                  {detail.insight.patterns.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              )}
              {detail.insight.recommendations.length > 0 && (
                <>
                  <h3 className="font-display text-base font-semibold text-ink">Suggested precautions</h3>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-muted marker:text-brand">
                    {detail.insight.recommendations.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          <section aria-labelledby="posts-heading" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2 id="posts-heading" className="section-title text-ink">
                Recent posts from {area.name}
              </h2>
              {feed.total > 0 && (
                <Link href={`/?area=${area.slug}`} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand hover:underline">
                  All {feed.total} posts <ArrowRight aria-hidden className="size-4" />
                </Link>
              )}
            </div>
            {feed.posts.length === 0 ? (
              <EmptyState title="No published posts yet">Reviewed community posts from {area.name} will appear here.</EmptyState>
            ) : (
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 min-[1800px]:grid-cols-3">
                {feed.posts.slice(0, 4).map((p) => (
                  <li key={p.id} className="flex min-w-0">
                    <div className="w-full">
                      <PostCard post={p} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside aria-label="Alerts and safety instructions" className="min-w-0 space-y-4">
          <section aria-labelledby="alerts-heading" className="space-y-2">
            <h2 id="alerts-heading" className="card-title flex items-center gap-2 text-ink">
              <BellRing aria-hidden className="size-4 text-brand" /> Active alerts
            </h2>
            {detail.alerts.length === 0 ? (
              <p className="card p-3 text-sm text-muted">No active alerts for {area.name} right now.</p>
            ) : (
              detail.alerts.map((a) => <AlertCard key={a.id} alert={a} />)
            )}
          </section>

          <section aria-labelledby="tips-heading" className="card space-y-3 p-3">
            <h2 id="tips-heading" className="card-title flex items-center gap-2 text-ink">
              <ShieldCheck aria-hidden className="size-4 text-brand" /> Safety instructions
            </h2>
            <ul className="space-y-2">
              {detail.tips.map((t) => (
                <li key={t.id} className="tile p-3 text-sm">
                  <p className="font-semibold text-ink">{t.title}</p>
                  <p className="mt-0.5 text-muted">{t.body}</p>
                </li>
              ))}
              {detail.tips.length === 0 &&
                detail.generalTips.slice(0, 3).map((t) => (
                  <li key={t.id} className="tile p-3 text-sm">
                    <p className="font-semibold text-ink">{t.title}</p>
                    <p className="mt-0.5 text-muted">{t.body}</p>
                  </li>
                ))}
            </ul>
            <AskAboutArea slug={area.slug} />
            <Link href="/report" className="btn btn-secondary w-full">
              Report a concern in {area.name}
            </Link>
          </section>

          <ScoreRules />
          <details className="card p-3">
            <summary className="cursor-pointer text-sm font-semibold text-ink">How the concern level is calculated</summary>
            <div className="mt-3">
              <ConcernLegend thresholds={detail.thresholds} windowDays={filters.windowDays} />
            </div>
          </details>
        </aside>
      </div>
    </div>
  );
}

function AreaSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading area" className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="h-56 animate-pulse rounded-2xl bg-tint" />
        <div className="h-56 animate-pulse rounded-2xl bg-tint" />
      </div>
      <div className="h-48 animate-pulse rounded-2xl bg-tint" />
    </div>
  );
}

export default function AreaPage({ params, searchParams }: PageProps<"/areas/[slug]">) {
  return (
    <div className="w-full px-2 py-4 sm:px-3 sm:py-6">
      <Link href="/map" className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Safety map
      </Link>
      <Suspense fallback={<AreaSkeleton />}>
        <AreaOverview params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
