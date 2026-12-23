import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { getReviewItem } from "@/lib/queries/admin";
import { ReviewWorkspace } from "@/components/admin/ReviewWorkspace";

export const metadata: Metadata = { title: "Review report" };

export default async function ReviewPage({ params }: PageProps<"/admin/queue/[id]">) {
  const { id } = await params;
  const [item, categories, areas] = await Promise.all([
    getReviewItem(id),
    db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { slug: true, name: true, isActive: true } }),
    db.area.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true, isActive: true } }),
  ]);
  if (!item) notFound();
  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 py-6 sm:px-4">
      <Link href="/admin/queue" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Moderation queue
      </Link>
      <h1 className="sr-only">Review report</h1>
      <ReviewWorkspace key={`${item.report.id}-${item.report.status}-${item.analysis?.id ?? ""}`} item={item} categories={categories} areas={areas} />
    </div>
  );
}
