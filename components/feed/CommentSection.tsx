"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api-client";
import { commentSchema } from "@/lib/validation-content";
import { relativeTime } from "@/lib/format";
import { useToast } from "@/components/ui/Toast";
import { FlagButton } from "@/components/feed/FlagButton";

export interface CommentView {
  id: string;
  alias: string;
  body: string;
  createdAt: string;
}

export function CommentSection({
  reportId,
  initialComments,
  viewerAlias,
}: {
  reportId: string;
  initialComments: CommentView[];
  viewerAlias: string | null;
}) {
  const [comments, setComments] = useState(initialComments);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const toast = useToast();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = commentSchema.safeParse({ body });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    setPending(true);
    const res = await apiFetch<{ comment: CommentView & { status: string }; held: boolean; message: string }>(`/api/reports/${reportId}/comments`, {
      method: "POST",
      json: parsed.data,
    });
    setPending(false);
    if (!res.ok) {
      setError(res.error.fieldErrors?.body ?? res.error.error);
      return;
    }
    setBody("");
    if (res.data.held) {
      toast(res.data.message, "info");
    } else {
      setComments((c) => [...c, { ...res.data.comment, createdAt: String(res.data.comment.createdAt) }]);
      toast("Comment posted.");
    }
  }

  return (
    <section id="comments" aria-labelledby="comments-heading" className="card scroll-mt-24 p-3 sm:p-5">
      <h2 id="comments-heading" className="section-title text-ink">
        Comments ({comments.length})
      </h2>
      <p className="mt-1 text-xs text-muted">
        Keep it constructive: share safety advice, not names, phone numbers or accusations. Comments are screened and moderators can
        hide them.
      </p>

      {comments.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No comments yet. Share a safety tip or how you stay safe in this area.</p>
      ) : (
        <ul className="mt-4 divide-y divide-edge">
          {comments.map((c) => (
            <li key={c.id} className="flex gap-3 py-3">
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-xs font-bold text-muted">
                {c.alias.charAt(0)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span data-i18n="exact" className="font-semibold text-ink">{c.alias}</span>{" "}
                  <time dateTime={c.createdAt} className="text-xs text-faint" suppressHydrationWarning>
                    {relativeTime(c.createdAt)}
                  </time>
                </p>
                <p data-i18n="exact" className="mt-0.5 text-sm break-words whitespace-pre-line text-ink">{c.body}</p>
              </div>
              <FlagButton targetType="COMMENT" targetId={c.id} compact />
            </li>
          ))}
        </ul>
      )}

      {viewerAlias ? (
        <form onSubmit={onSubmit} noValidate className="mt-4 space-y-2 border-t border-edge pt-4">
          <label htmlFor="comment-body" className="label">
            Comment as <span className="font-semibold">{viewerAlias}</span>
          </label>
          <textarea
            id="comment-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            maxLength={1000}
            className="input"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "comment-error" : undefined}
            placeholder="Share safety advice or a helpful tip…"
          />
          {error && (
            <p id="comment-error" className="field-error">
              {error}
            </p>
          )}
          <div className="flex justify-end">
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {pending ? "Posting…" : "Post comment"}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-4 rounded-xl bg-tint p-4 text-sm text-muted ring-1 ring-edge">
          <Link href={`/login?next=${encodeURIComponent(`/posts/${reportId}#comments`)}`} className="font-semibold text-brand underline">
            Log in
          </Link>{" "}
          or{" "}
          <Link href={`/register?next=${encodeURIComponent(`/posts/${reportId}#comments`)}`} className="font-semibold text-brand underline">
            create an anonymous account
          </Link>{" "}
          to comment and react.
        </div>
      )}
    </section>
  );
}
