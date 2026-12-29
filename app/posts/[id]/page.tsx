import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarDays, Lightbulb, MapPin, PlusCircle, ShieldCheck, type LucideIcon } from "lucide-react";
import { io } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { getPublicPost, getVisibleComments } from "@/lib/queries/feed";
import { formatDate, relativeTime } from "@/lib/format";
import { CategoryChip } from "@/components/feed/CategoryChip";
import { ReactionBar } from "@/components/feed/ReactionBar";
import { ShareButton } from "@/components/feed/ShareButton";
import { FlagButton } from "@/components/feed/FlagButton";
import { CommentSection } from "@/components/feed/CommentSection";
import { FeedDisclaimer } from "@/components/feed/FeedDisclaimer";
import { DemoBadge } from "@/components/feed/PostCard";
import { AreaMiniMap } from "@/components/map/AreaMiniMap";

export const metadata: Metadata = { title: "Awareness post" };

async function PostDetail({ params }: { params: PageProps<"/posts/[id]">["params"] }) {
  const { id } = await params;
  await io(); // relative times below read the clock
  const user = await getCurrentUser();
  const post = await getPublicPost(id, user?.id ?? null);
  if (!post) notFound();
  const comments = await getVisibleComments(post.id);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-5">
        <article aria-labelledby="post-title">
          {post.imagePath && (
            <div className="relative -mx-2 aspect-[4/3] overflow-hidden bg-tint sm:mx-0 sm:aspect-[16/9] sm:rounded-t-3xl">
              <Image src={post.imagePath} alt="Image attached to this awareness post" fill priority sizes="(min-width: 1024px) 760px, 100vw" className="object-cover" />
            </div>
          )}
          <div className={`card relative space-y-4 p-3 sm:p-5 ${post.imagePath ? "-mx-2 -mt-6 sm:mx-0" : ""}`}>
            <div className="flex flex-wrap items-center gap-2">
              <CategoryChip name={post.category.name} colour={post.category.colour} icon={post.category.icon} />
              {post.isDemo && <DemoBadge />}
            </div>
            <h1 id="post-title" data-i18n="exact" className="detail-title text-ink">
              {post.title}
            </h1>
            <p className="text-xs text-muted">
              Shared by <strong className="font-semibold text-ink">{post.alias}</strong>
              {post.observedAt && <> · Observed around {formatDate(post.observedAt)}</>}
            </p>

            <ul className="flex flex-wrap gap-2">
              <Fact tone="tone-blue" Icon={MapPin} label="Area">
                <Link href={`/areas/${post.area.slug}`} className="underline-offset-2 hover:underline">
                  {post.area.name}
                </Link>
              </Fact>
              <Fact tone="tone-violet" Icon={CalendarDays} label="Published">
                <time dateTime={post.publishedAt}>{relativeTime(post.publishedAt)}</time>
              </Fact>
              <Fact tone="tone-teal" Icon={ShieldCheck} label="Status">
                {post.isDemo ? "Demo" : "Reviewed"}
              </Fact>
            </ul>

            <div className="rounded-2xl bg-brand/[0.07] p-3.5">
              <p className="text-xs font-semibold text-brand">{post.isDemo ? "Summary · demo content" : "Summary · reviewed by a moderator"}</p>
              <p data-i18n="exact" className="mt-1 text-ink">{post.summary}</p>
            </div>

            <div>
              <h2 className="sr-only">Full report</h2>
              <p data-i18n="exact" className="leading-relaxed break-words whitespace-pre-line text-ink">{post.description}</p>
            </div>

            <FeedDisclaimer>
              {post.isDemo
                ? "This is a made-up example that shows how the site works. It did not happen, and the photo is a stock picture, not the place described. For emergencies call 112."
                : "This is a community concern shared for awareness and reviewed by a moderator. It is not a verified fact or an official finding. For emergencies call 112."}
            </FeedDisclaimer>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge pt-4">
              <ReactionBar reportId={post.id} initialCounts={post.reactions} initialMine={post.myReaction} />
              <div className="flex items-center gap-1">
                <ShareButton postId={post.id} title={post.title} />
                <FlagButton targetType="REPORT" targetId={post.id} />
              </div>
            </div>
          </div>
        </article>

        <Link href="/report" className="hero-card tone-pink flex min-h-16 items-center gap-3 rounded-3xl px-4 py-3 text-white shadow-card">
          <PlusCircle aria-hidden className="size-6 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold">Seen something similar?</span>
            <span className="block text-xs text-white">Report it anonymously</span>
          </span>
          <span aria-hidden className="arrow-btn">
            <ArrowRight className="size-4" />
          </span>
        </Link>

        <CommentSection
          reportId={post.id}
          viewerAlias={user?.alias ?? null}
          initialComments={comments.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() }))}
        />
      </div>

      <aside className="space-y-4" aria-label="Area and safety information">
        <section className="card overflow-hidden" aria-labelledby="area-heading">
          <div className="h-56">
            <AreaMiniMap lat={post.areaGeo.lat} lng={post.areaGeo.lng} radius={post.areaGeo.radius} label={post.areaGeo.name} colour={post.category.colour} />
          </div>
          <div className="p-4">
            <h2 id="area-heading" className="card-title text-ink">
              {post.areaGeo.name}
            </h2>
            <p className="mt-1 text-xs text-muted">Approximate area only. Exact locations are never shown.</p>
            <Link href={`/areas/${post.areaGeo.slug}`} className="btn btn-secondary mt-3 w-full">
              Area safety overview
            </Link>
          </div>
        </section>
        <section className="card p-3" aria-labelledby="tip-heading">
          <h2 id="tip-heading" className="card-title flex items-center gap-2 text-brand">
            <Lightbulb aria-hidden className="size-5" /> Safety tip: {post.category.name}
          </h2>
          <p className="mt-1 text-sm text-muted">{post.categoryTip}</p>
          <Link href={`/alerts#tips-${post.category.slug}`} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-2">
            More {post.category.name.toLowerCase()} tips
          </Link>
        </section>
      </aside>
    </div>
  );
}

function Fact({ tone, Icon, label, children }: { tone: string; Icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <li className={`tile ${tone} flex min-w-min flex-1 flex-col items-center gap-1 px-1.5 py-3 text-center`}>
      <Icon aria-hidden className="tone-ink size-5" />
      <span className="text-xs leading-tight text-muted">{label}</span>
      <span className="max-w-full text-xs leading-tight font-semibold break-words text-ink">{children}</span>
    </li>
  );
}

function PostSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading post" className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="card space-y-3 overflow-hidden">
        <div className="aspect-[16/9] animate-pulse bg-tint" />
        <div className="space-y-3 p-6">
          <div className="h-6 w-2/3 animate-pulse rounded bg-tint" />
          <div className="h-4 w-full animate-pulse rounded bg-tint" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-tint" />
        </div>
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-tint" />
    </div>
  );
}

export default function PostPage({ params }: PageProps<"/posts/[id]">) {
  return (
    <div className="w-full px-2 py-4 sm:px-3 sm:py-6">
      <Link href="/" className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Back to feed
      </Link>
      <Suspense fallback={<PostSkeleton />}>
        <PostDetail params={params} />
      </Suspense>
    </div>
  );
}
