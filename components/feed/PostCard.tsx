import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin, MessageSquare } from "lucide-react";
import type { PostCard as PostCardData } from "@/lib/queries/feed";
import { relativeTime, formatDate } from "@/lib/format";
import { CategoryChip } from "@/components/feed/CategoryChip";
import { ReactionBar } from "@/components/feed/ReactionBar";
import { ShareButton } from "@/components/feed/ShareButton";

export function DemoBadge() {
  return (
    <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-ink ring-1 ring-edge" title="Generic example content created for demonstration">
      Demo content
    </span>
  );
}

export function PostCard({ post, priority = false }: { post: PostCardData; priority?: boolean }) {
  return (
    <article className="card flex h-full flex-col overflow-hidden" aria-labelledby={`post-${post.id}-title`}>
      <header className="flex items-center gap-3 px-3 py-2.5 text-white" style={{ backgroundColor: post.category.colour }}>
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl font-display text-base font-extrabold bg-white" style={{ color: post.category.colour }}>
          {post.alias.charAt(0)}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          {/* Always two lines, so photos in a row line up. */}
          <p className="flex items-baseline justify-between gap-2">
            <span data-i18n="exact" className="min-w-0 truncate text-base font-semibold">{post.alias}</span>
            <time dateTime={post.publishedAt} title={formatDate(post.publishedAt, true)} className="shrink-0 text-sm whitespace-nowrap">
              {relativeTime(post.publishedAt)}
            </time>
          </p>
          <p className="flex items-center gap-1 text-sm">
            <MapPin aria-hidden className="size-3 shrink-0" />
            <Link href={`/areas/${post.area.slug}`} className="min-w-0 truncate hover:underline">
              {post.area.name}
            </Link>
          </p>
        </div>
      </header>

      {post.imagePath && (
        <Link href={`/posts/${post.id}`} tabIndex={-1} aria-hidden className="relative block aspect-[3/2] overflow-hidden bg-tint">
          <Image
            src={post.imagePath}
            alt=""
            fill
            sizes="(min-width: 1280px) 340px, (min-width: 640px) 45vw, 100vw"
            className="object-cover"
            priority={priority}
          />
          <span className="arrow-btn absolute right-3 bottom-3">
            <ArrowRight className="size-4" />
          </span>
        </Link>
      )}

      <div className="flex flex-1 flex-col gap-2 px-3 pt-3 pb-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryChip name={post.category.name} colour={post.category.colour} icon={post.category.icon} />
          {post.isDemo && <DemoBadge />}
        </div>
        <h3 id={`post-${post.id}-title`} className="name-title text-ink">
          <Link href={`/posts/${post.id}`} data-i18n="exact" className="hover:underline">
            {post.title}
          </Link>
        </h3>
        <p data-i18n="exact" className="line-clamp-3 text-base text-muted">{post.summary}</p>
        <div className="mt-auto pt-2">
          <ReactionBar reportId={post.id} initialCounts={post.reactions} initialMine={post.myReaction} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-edge pt-1">
          <Link
            href={`/posts/${post.id}#comments`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm whitespace-nowrap font-semibold text-muted hover:text-ink"
          >
            <MessageSquare aria-hidden className="size-4" />
            {post.commentCount} comment{post.commentCount === 1 ? "" : "s"}
          </Link>
          <ShareButton postId={post.id} title={post.title} />
        </div>
      </div>
    </article>
  );
}

export function PostCardSkeleton() {
  return (
    <div aria-hidden className="card overflow-hidden">
      <div className="flex items-center gap-2 p-4">
        <div className="size-9 animate-pulse rounded-full bg-tint" />
        <div className="h-3 w-32 animate-pulse rounded bg-tint" />
      </div>
      <div className="mx-2 aspect-[3/2] animate-pulse rounded-lg bg-tint" />
      <div className="space-y-2 p-4">
        <div className="h-4 w-3/4 animate-pulse rounded bg-tint" />
        <div className="h-3 w-full animate-pulse rounded bg-tint" />
        <div className="h-3 w-5/6 animate-pulse rounded bg-tint" />
      </div>
    </div>
  );
}
