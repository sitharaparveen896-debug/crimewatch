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
    <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-800 ring-1 ring-violet-500/30" title="Generic example content created for demonstration">
      Demo content
    </span>
  );
}

export function PostCard({ post, priority = false }: { post: PostCardData; priority?: boolean }) {
  return (
    <article className="card flex flex-col p-2" aria-labelledby={`post-${post.id}-title`}>
      <header className="flex items-center gap-2.5 px-2 pt-1.5 pb-2.5">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-tint text-sm font-semibold text-brand">
          {post.alias.charAt(0)}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold text-ink">{post.alias}</p>
          <p className="flex flex-wrap items-center gap-x-1 text-xs text-muted">
            <MapPin aria-hidden className="size-3 shrink-0" />
            <Link href={`/areas/${post.area.slug}`} className="hover:underline">
              {post.area.name}
            </Link>
            <span aria-hidden>·</span>
            <time dateTime={post.publishedAt} title={formatDate(post.publishedAt, true)} className="whitespace-nowrap">
              {relativeTime(post.publishedAt)}
            </time>
          </p>
        </div>
        {post.isDemo && <DemoBadge />}
      </header>

      {post.imagePath && (
        <Link href={`/posts/${post.id}`} tabIndex={-1} aria-hidden className="relative block aspect-[3/2] overflow-hidden rounded-[1.25rem] bg-tint">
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

      <div className="flex flex-1 flex-col gap-1.5 px-2 pt-3 pb-1">
        <div>
          <CategoryChip name={post.category.name} colour={post.category.colour} icon={post.category.icon} />
        </div>
        <h3 id={`post-${post.id}-title`} className="text-base leading-snug font-semibold text-ink">
          <Link href={`/posts/${post.id}`} className="hover:underline">
            {post.title}
          </Link>
        </h3>
        <p className="line-clamp-3 text-sm text-muted">{post.summary}</p>
        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2">
          <ReactionBar reportId={post.id} initialCounts={post.reactions} initialMine={post.myReaction} />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-edge pt-1">
          <Link
            href={`/posts/${post.id}#comments`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-xs font-medium text-muted hover:text-ink"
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
      <div className="mx-2 aspect-[3/2] animate-pulse rounded-[1.25rem] bg-tint" />
      <div className="space-y-2 p-4">
        <div className="h-4 w-3/4 animate-pulse rounded bg-tint" />
        <div className="h-3 w-full animate-pulse rounded bg-tint" />
        <div className="h-3 w-5/6 animate-pulse rounded bg-tint" />
      </div>
    </div>
  );
}
