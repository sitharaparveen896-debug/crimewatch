import { Suspense } from "react";
import Link from "next/link";
import { MapPin, PlusCircle } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { filtersToQuery, getFeed, getFilterOptions, getMatchingAreas, hasActiveFilters, parseFeedFilters } from "@/lib/queries/feed";
import { getActiveAlerts } from "@/lib/queries/alerts";
import { AlertCard } from "@/components/feed/AlertBanner";
import { HomeOverview } from "@/components/home/HomeOverview";
import { getConcernThresholds } from "@/lib/concern";
import { getAreasOverview, getMapPins, parseMapFilters } from "@/lib/queries/areas";
import { FeedFilters } from "@/components/feed/FeedFilters";
import { PostCard, PostCardSkeleton } from "@/components/feed/PostCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { FeedDisclaimer } from "@/components/feed/FeedDisclaimer";

async function FeedSection({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const filters = parseFeedFilters(await searchParams);
  await io(); // cards render relative times
  const user = await getCurrentUser();
  const active = hasActiveFilters(filters);
  const [options, feed, alerts, tips, places, home] = await Promise.all([
    getFilterOptions(),
    getFeed(filters, user?.id ?? null),
    getActiveAlerts({ limit: 5 }),
    db.safetyTip.findMany({ where: { categoryId: null }, orderBy: { sortOrder: "asc" }, take: 2, select: { id: true, title: true, body: true } }),
    getMatchingAreas(filters.q),
    active
      ? null
      : getConcernThresholds().then(async (t) => {
          const f = parseMapFilters({}, t.windowDays);
          const [overview, pins] = await Promise.all([getAreasOverview(f), getMapPins(f)]);
          return { overview, pins };
        }),
  ]);
  const activeCount = [filters.q, filters.category, filters.area, filters.concern, filters.range !== "all" ? filters.range : ""].filter(Boolean).length;

  const FeedHeading = active ? "h1" : "h2"; // the map headline is the h1 otherwise

  return (
    <>
    {home && <HomeOverview {...home} />}
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-5 xl:grid-cols-[18rem_minmax(0,1fr)_20rem] 2xl:grid-cols-[20rem_minmax(0,1fr)_24rem]">
      <aside aria-label="Search and filters">
        <FeedFilters
          categories={options.categories}
          areas={options.areas}
          current={{ q: filters.q, category: filters.category, area: filters.area, concern: filters.concern, range: filters.range, sort: filters.sort }}
          activeCount={activeCount}
        />
      </aside>

      <section aria-labelledby="feed-heading" className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <FeedHeading id="feed-heading" className="section-title text-ink">
              {active ? "Search results" : "Community awareness feed"}
            </FeedHeading>
            <p className="text-sm text-muted" aria-live="polite">
              {feed.total} reviewed post{feed.total === 1 ? "" : "s"}
              {filters.q && (
                <>
                  {" "}
                  matching “<span data-i18n="raw" className="font-medium text-ink">{filters.q}</span>”
                </>
              )}
            </p>
          </div>
        </div>
        {feed.corrected && (
          <p className="text-base text-ink">
            Showing results for <strong data-i18n="raw">{feed.corrected}</strong>
          </p>
        )}
        {feed.partial && <p className="font-semibold text-ink">No post has all of these words. These posts have some of them.</p>}
        {places.length > 0 && (
          <nav aria-label="Matching areas" className="flex flex-wrap gap-2">
            {places.map((a) => (
              <Link key={a.slug} href={`/areas/${a.slug}`} className="btn tone-fill tone-blue">
                <MapPin aria-hidden className="size-4" /> {a.name}
              </Link>
            ))}
          </nav>
        )}
        <FeedDisclaimer />

        {feed.posts.length === 0 ? (
          <EmptyState
            title="No posts match these filters"
            action={
              <Link href="/" className="btn btn-primary">
                Clear filters
              </Link>
            }
          >
            Try a different keyword, widen the time range or choose another area. Only moderator-reviewed posts appear here.
          </EmptyState>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 min-[1800px]:grid-cols-3">
              {feed.posts.map((post, i) => (
                <li key={post.id} className="flex min-w-0">
                  <div className="w-full">
                    <PostCard post={post} priority={i < 2} />
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-col items-center gap-2 pt-2">
              <p className="text-sm text-muted">
                Showing {feed.posts.length} of {feed.total}
              </p>
              {feed.hasMore && (
                <Link href={`/${filtersToQuery({ ...filters, page: filters.page + 1 })}`} scroll={false} className="btn btn-secondary">
                  Load more posts
                </Link>
              )}
            </div>
          </>
        )}
      </section>

      <aside aria-label="Alerts and tips" className="hidden space-y-4 xl:block">
        <div className="space-y-2">
          <h2 className="card-title text-ink">Active safety alerts</h2>
          {alerts.length === 0 ? (
            <p className="text-sm text-muted">No active alerts right now.</p>
          ) : (
            alerts.slice(0, 3).map((a) => <AlertCard key={a.id} alert={a} compact />)
          )}
          <Link href="/alerts" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">
            All alerts &amp; tips
          </Link>
        </div>
        {/* Follows the page, so this column is not empty beside a long feed. */}
        <div className="sticky top-24 space-y-4">
        <div className="card space-y-3 p-3">
          <h2 className="card-title text-ink">Seen something concerning?</h2>
          <p className="text-sm text-muted">Share it anonymously. A moderator reviews every report before anything is published.</p>
          <Link href="/report" className="btn btn-report w-full">
            <PlusCircle aria-hidden className="size-4" /> Report a concern
          </Link>
        </div>
        {tips.map((t) => (
          <div key={t.id} className="rounded-2xl border border-edge p-4">
            <h2 className="card-title text-ink">{t.title}</h2>
            <p className="mt-1 text-sm text-muted">{t.body}</p>
          </div>
        ))}
        </div>
      </aside>
    </div>
    </>
  );
}

function FeedSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-5" aria-busy="true" aria-label="Loading feed">
      <div className="h-16 w-64 rounded-xl bg-tint-hover lg:col-span-2" />
      <div className="-mx-2 h-[calc(100svh-34.25rem)] min-h-72 bg-tint-hover sm:mx-0 sm:rounded-2xl lg:col-span-2 lg:h-[30rem]" />
      <div className="hidden h-96 animate-pulse rounded-2xl bg-tint lg:block" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <PostCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="w-full px-2 py-4 sm:px-3 sm:py-6">
      <Suspense fallback={<FeedSkeleton />}>
        <FeedSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
