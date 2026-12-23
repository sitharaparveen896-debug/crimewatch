import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { getModerationInbox } from "@/lib/queries/admin";
import { relativeTime } from "@/lib/format";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { FLAG_LABEL } from "@/components/admin/RiskBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusBadge } from "@/components/ui/StatusBadge";

export const metadata: Metadata = { title: "Flags and comments" };

function CommentActions({ id, status }: { id: string; status: string }) {
  const endpoint = `/api/admin/comments/${id}`;
  return (
    <div className="flex flex-wrap gap-2">
      {status !== "VISIBLE" && (
        <ActionDialog label="Show" title="Show this comment?" description="It becomes visible on the post." confirmLabel="Show comment" endpoint={endpoint} method="PATCH" body={{ action: "show" }} />
      )}
      {status !== "HIDDEN" && (
        <ActionDialog label="Hide" title="Hide this comment?" description="It is removed from the post but kept for audit." confirmLabel="Hide comment" endpoint={endpoint} method="PATCH" body={{ action: "hide" }} />
      )}
      <ActionDialog
        label="Delete"
        buttonClass="btn btn-secondary text-danger-ink"
        title="Delete this comment?"
        description="Soft delete: it disappears everywhere; the audit entry remains."
        confirmLabel="Delete"
        danger
        endpoint={endpoint}
        method="PATCH"
        body={{ action: "delete" }}
      />
    </div>
  );
}

export default async function FlagsPage() {
  await io();
  const { flags, heldComments } = await getModerationInbox();
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-3 py-6 sm:px-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">Flags and comments</h1>
        <p className="text-sm text-muted">Reader flags and comments held by screening (Section 9 rules 5 and 6).</p>
      </div>

      <section aria-labelledby="held-h" className="space-y-3">
        <h2 id="held-h" className="text-lg font-bold text-ink">
          Comments held for review ({heldComments.length})
        </h2>
        {heldComments.length === 0 ? (
          <p className="card p-4 text-sm text-muted">No comments are waiting.</p>
        ) : (
          <ul className="space-y-3">
            {heldComments.map((c) => (
              <li key={c.id} className="card space-y-2 p-4">
                <p className="text-xs text-faint">
                  {c.alias} on <Link href={`/posts/${c.report.id}`} className="text-brand hover:underline">{c.report.title}</Link> · {relativeTime(c.createdAt)}
                </p>
                <p className="text-ink">{c.body}</p>
                {c.flags.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5 text-xs">
                    {c.flags.map((f, i) => (
                      <li key={i} className="rounded-full bg-danger/10 px-2 py-0.5 text-danger-ink ring-1 ring-danger/40" title={f.detail}>
                        {FLAG_LABEL[f.type] ?? f.type}: {f.detail}
                      </li>
                    ))}
                  </ul>
                )}
                <CommentActions id={c.id} status="PENDING" />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="flags-h" className="space-y-3">
        <h2 id="flags-h" className="text-lg font-bold text-ink">
          Open flags ({flags.length})
        </h2>
        {flags.length === 0 ? (
          <EmptyState title="No open flags">When readers flag a post or comment, it appears here.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {flags.map((f) => (
              <li key={f.id} className="card space-y-2 p-4">
                <p className="text-xs text-faint">
                  {f.targetType === "REPORT" ? "Post" : "Comment"} flagged {relativeTime(f.createdAt)}
                </p>
                <p className="text-ink">
                  <span className="font-semibold">Reason:</span> {f.reason}
                </p>
                {f.report && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl bg-tint p-3 text-sm ring-1 ring-edge">
                    <Link href={`/admin/queue/${f.report.id}`} className="min-w-0 font-semibold text-ink hover:underline">
                      {f.report.title}
                    </Link>
                    <StatusBadge status={f.report.status} />
                    {f.report.deletedAt && <span className="text-xs text-danger-ink">deleted</span>}
                  </div>
                )}
                {f.comment && (
                  <div className="space-y-2 rounded-xl bg-tint p-3 text-sm ring-1 ring-edge">
                    <p className="text-xs text-faint">
                      {f.comment.alias} on{" "}
                      <Link href={`/posts/${f.comment.report.id}`} className="text-brand hover:underline">
                        {f.comment.report.title}
                      </Link>{" "}
                      · {f.comment.deletedAt ? "deleted" : f.comment.status.toLowerCase()}
                    </p>
                    <p className="text-ink">{f.comment.body}</p>
                    {!f.comment.deletedAt && <CommentActions id={f.comment.id} status={f.comment.status} />}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 border-t border-edge pt-3">
                  {f.report && (
                    <Link href={`/admin/queue/${f.report.id}`} className="btn btn-secondary">
                      Review post
                    </Link>
                  )}
                  <ActionDialog
                    label="Mark resolved"
                    title="Mark this flag resolved?"
                    description="Use this when you have acted on it (edited, unpublished or hidden the content)."
                    confirmLabel="Resolve"
                    endpoint={`/api/admin/flags/${f.id}`}
                    method="PATCH"
                    body={{ action: "resolve" }}
                    field={{ name: "note", label: "Note (internal, optional)" }}
                  />
                  <ActionDialog
                    label="Dismiss"
                    title="Dismiss this flag?"
                    description="Use this when the content is fine as it is."
                    confirmLabel="Dismiss"
                    endpoint={`/api/admin/flags/${f.id}`}
                    method="PATCH"
                    body={{ action: "dismiss" }}
                    field={{ name: "note", label: "Note (internal, optional)" }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
