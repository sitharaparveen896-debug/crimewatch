"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { AlertTriangle, Ban, CheckCircle2, Copy, Eraser, FileWarning, Flag, RefreshCw, Send, ShieldAlert, Sparkles, Trash2, Undo2 } from "lucide-react";
import type { ReviewItem } from "@/lib/queries/admin";
import { redactPersonalData } from "@/lib/ai/local";
import { flagFragments, publicationBlockers } from "@/lib/ai/publish-check";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { FLAG_LABEL, RiskBadge, SourceBadge } from "@/components/admin/RiskBadge";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { useAction } from "@/components/admin/useAction";

interface Props {
  item: ReviewItem;
  categories: { slug: string; name: string; isActive: boolean }[];
  areas: { slug: string; name: string; isActive: boolean }[];
}

const PUBLISHABLE = ["PENDING", "IN_REVIEW", "CHANGES_REQUESTED"];

/** Wraps flagged fragments in <mark> so the moderator can find them. */
function Highlighted({ text, fragments }: { text: string; fragments: string[] }) {
  const parts = useMemo(() => {
    const frags = fragments.filter((f) => f.length >= 3).sort((a, b) => b.length - a.length);
    if (!frags.length) return [text];
    const esc = frags.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    return text.split(new RegExp(`(${esc.join("|")})`, "gi"));
  }, [text, fragments]);
  const lower = new Set(fragments.map((f) => f.toLowerCase()));
  return (
    <>
      {parts.map((p, i) =>
        lower.has(p.toLowerCase()) ? (
          <mark key={i} className="rounded bg-danger/25 px-0.5 text-danger-ink">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function Section({ title, icon, children, id }: { title: string; icon?: ReactNode; children: ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="card space-y-3 p-4 sm:p-5">
      <h2 id={id} className="flex items-center gap-2 font-bold text-ink">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

export function ReviewWorkspace({ item, categories, areas }: Props) {
  const { report: r, analysis: ai } = item;
  const endpoint = `/api/admin/reports/${r.id}`;
  const aiFlags = useMemo(() => ai?.flags ?? [], [ai]);
  const fragments = useMemo(() => aiFlags.filter((f) => f.type === "personal_data" || f.type === "identifying_details").flatMap((f) => flagFragments(f.detail)), [aiFlags]);
  const canPublish = PUBLISHABLE.includes(r.status) && !r.deletedAt;
  const isPublic = r.status === "PUBLISHED" || r.status === "REFERRED";

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-5">
        <Section id="sub-h" title="Original submission" icon={<FileWarning aria-hidden className="size-5 text-brand" />}>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={r.status} />
            {r.escalatedAt && (
              <span className="inline-flex items-center gap-1 rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger-ink ring-1 ring-danger/50">
                <AlertTriangle aria-hidden className="size-3" /> Escalated {formatDate(r.escalatedAt, true)}
              </span>
            )}
            {r.isDemo && <span className="rounded-full bg-violet-500/10 px-2.5 py-0.5 text-xs font-semibold text-violet-800 ring-1 ring-violet-500/30">Demo content</span>}
            {r.deletedAt && <span className="rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger-ink ring-1 ring-danger/50">Deleted</span>}
          </div>
          <h3 className="text-xl font-bold text-ink">
            <Highlighted text={r.title} fragments={fragments} />
          </h3>
          <p className="text-sm whitespace-pre-line text-muted">
            <Highlighted text={r.description} fragments={fragments} />
          </p>
          {r.imagePath && (
            <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-tint ring-1 ring-edge">
              <Image src={r.imagePath} alt="Image attached by the reporter (check for faces, number plates and documents)" fill sizes="(min-width: 1024px) 700px, 100vw" className="object-contain" />
            </div>
          )}
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-faint">Category · area</dt>
              <dd className="text-ink">
                {r.category.name} · {r.area.name}
              </dd>
            </div>
            <div>
              <dt className="text-faint">Submitted</dt>
              <dd className="text-ink">{formatDate(r.createdAt, true)}</dd>
            </div>
            <div>
              <dt className="text-faint">Observed</dt>
              <dd className="text-ink">{r.observedAt ? formatDate(r.observedAt, true) : "Not given"}</dd>
            </div>
            <div>
              <dt className="text-faint">Reporter</dt>
              <dd className="text-ink">{r.anonymous ? "Anonymous (no account)" : `Linked account, shown as ${r.alias}`}</dd>
            </div>
            <div>
              <dt className="text-faint">Tracking code</dt>
              <dd className="font-mono text-ink">{r.trackingCode}</dd>
            </div>
            <div>
              <dt className="text-faint">Contact (admin only)</dt>
              <dd className="break-words text-ink">{r.optionalContact ?? "None given"}</dd>
            </div>
          </dl>
          {r.moderatorNote && r.status === "CHANGES_REQUESTED" && (
            <p className="rounded-lg bg-violet-500/10 px-3 py-2 text-sm text-violet-800 ring-1 ring-violet-500/30">Waiting for the reporter. Your note: {r.moderatorNote}</p>
          )}
          {r.rejectionReason && r.status === "REJECTED" && <p className="rounded-lg bg-tint px-3 py-2 text-sm text-muted ring-1 ring-edge">Rejection reason sent to reporter: {r.rejectionReason}</p>}
          {isPublic && (
            <Link href={`/posts/${r.id}`} className="btn btn-secondary w-full sm:w-auto">
              View public post
            </Link>
          )}
        </Section>

        {canPublish && <PublishForm item={item} categories={categories} areas={areas} />}

        <Section id="audit-h" title="History">
          {item.audit.length === 0 && <p className="text-sm text-muted">No actions recorded yet (seeded demo reports have no submission entry).</p>}
          <ol className="space-y-2 text-sm">
            {item.audit.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-x-3 border-b border-edge pb-2 last:border-0">
                <span className="min-w-0 text-ink">
                  <strong className="font-semibold">{a.action.replaceAll("_", " ").toLowerCase()}</strong> <span className="text-muted">by {a.actor}</span>
                  {"reason" in a.details && <span className="block text-muted">Reason: {String(a.details.reason)}</span>}
                  {"note" in a.details && a.details.note ? <span className="block text-muted">Note: {String(a.details.note)}</span> : null}
                </span>
                <time dateTime={a.createdAt} className="text-xs whitespace-nowrap text-faint">
                  {formatDate(a.createdAt, true)}
                </time>
              </li>
            ))}
          </ol>
        </Section>
      </div>

      <aside aria-label="AI triage and decisions" className="min-w-0 space-y-5">
        <Section id="ai-h" title="AI triage" icon={<Sparkles aria-hidden className="size-5 text-brand" />}>
          {ai ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <SourceBadge source={ai.source} />
                <RiskBadge level={ai.riskLevel} />
              </div>
              <p className="text-xs text-faint">
                {ai.source === "CLAUDE" ? `Model ${ai.model ?? "Claude"}` : "Rule-based local analysis"} · {formatDate(ai.createdAt, true)}
                {item.analysisCount > 1 && ` · ${item.analysisCount} runs kept`}
              </p>
              {ai.fallbackReason && <p className="rounded-lg bg-tint px-3 py-2 text-xs text-muted ring-1 ring-edge">Claude was unavailable, so local analysis was used: {ai.fallbackReason}</p>}
              <div>
                <h3 className="text-sm font-semibold text-ink">Suggested summary</h3>
                <p className="text-sm text-muted">{ai.summary}</p>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-ink">Suggested category</h3>
                <p className="text-sm text-muted">
                  {ai.suggestedCategoryName ?? ai.suggestedCategorySlug ?? "None"}
                  {ai.confidence !== null && ` (${Math.round(ai.confidence * 100)}% confidence)`}
                  {ai.suggestedCategorySlug === r.category.slug && " · matches the reporter's choice"}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-ink">Risk flags</h3>
                {aiFlags.length === 0 ? (
                  <p className="text-sm text-muted">No problems found. Still read the text yourself.</p>
                ) : (
                  <ul className="mt-1 space-y-1.5">
                    {aiFlags.map((f, i) => (
                      <li key={i} className="rounded-lg bg-danger/[0.07] px-3 py-2 text-sm ring-1 ring-danger/40">
                        <span className="font-semibold text-danger-ink">{FLAG_LABEL[f.type] ?? f.type}</span>
                        <span className="block text-muted">{f.detail}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">No analysis yet. It runs automatically after submission; you can run it now.</p>
          )}
          <ActionDialog
            label={
              <>
                <RefreshCw aria-hidden className="size-4" /> Re-run analysis
              </>
            }
            buttonClass="btn btn-secondary w-full"
            title="Re-run AI triage?"
            description="Runs Claude (or local analysis) again on the current text. Previous results are kept for audit. AI never changes the report's status."
            confirmLabel="Run analysis"
            endpoint={endpoint}
            method="PATCH"
            body={{ action: "reanalyze" }}
          />
        </Section>

        {(item.duplicates.length > 0 || item.duplicatesDismissed) && (
          <Section id="dup-h" title="Possible duplicates" icon={<Copy aria-hidden className="size-5 text-sky-800" />}>
            {item.duplicatesDismissed ? (
              <p className="text-sm text-muted">You dismissed the duplicate suggestions for this report.</p>
            ) : (
              <>
                <ul className="space-y-2">
                  {item.duplicates.map((d) => (
                    <li key={d.id} className="space-y-2 rounded-xl bg-tint p-3 text-sm ring-1 ring-edge">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/admin/queue/${d.id}`} className="min-w-0 font-semibold text-ink hover:underline">
                          {d.title}
                        </Link>
                        <StatusBadge status={d.status} />
                      </div>
                      <p className="text-xs text-faint">
                        {Math.round(d.score * 100)}% similar · submitted {formatDate(d.createdAt)}
                      </p>
                      {canPublish && (
                        <ActionDialog
                          label="Merge into this report"
                          buttonClass="btn btn-secondary w-full"
                          title="Merge as a duplicate?"
                          description="This report will be closed as a duplicate of the earlier one. The reporter is told the concern was already reported."
                          confirmLabel="Merge"
                          endpoint={endpoint}
                          method="PATCH"
                          body={{ action: "merge", intoId: d.id }}
                        />
                      )}
                    </li>
                  ))}
                </ul>
                <ActionDialog
                  label="Not duplicates, dismiss"
                  buttonClass="btn btn-secondary w-full"
                  title="Dismiss duplicate suggestions?"
                  confirmLabel="Dismiss"
                  endpoint={endpoint}
                  method="PATCH"
                  body={{ action: "dismiss_duplicates" }}
                />
              </>
            )}
          </Section>
        )}

        {item.flags.length > 0 && (
          <Section id="flags-h" title="Flags from readers" icon={<Flag aria-hidden className="size-5 text-danger-ink" />}>
            <ul className="space-y-2 text-sm">
              {item.flags.map((f) => (
                <li key={f.id} className="rounded-xl bg-tint p-3 ring-1 ring-edge">
                  <p className="text-ink">{f.reason}</p>
                  <p className="text-xs text-faint">
                    {f.status.toLowerCase()} · {formatDate(f.createdAt, true)}
                  </p>
                </li>
              ))}
            </ul>
            <Link href="/admin/flags" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">
              Handle flags
            </Link>
          </Section>
        )}

        <Section id="decide-h" title="Decision">
          <div className="grid gap-2">
            {canPublish && (
              <>
                {r.status !== "CHANGES_REQUESTED" && (
                  <ActionDialog
                    label={
                      <>
                        <Undo2 aria-hidden className="size-4" /> Request changes
                      </>
                    }
                    buttonClass="btn btn-secondary w-full"
                    title="Ask the reporter for changes"
                    description="The reporter sees this note when they track the report and can edit and resubmit. Do not include anything you would not want them to read."
                    confirmLabel="Send request"
                    endpoint={endpoint}
                    method="PATCH"
                    body={{ action: "request_changes" }}
                    field={{ name: "note", label: "Note to the reporter", placeholder: "Please remove the vehicle number and describe what you saw without naming anyone." }}
                  />
                )}
                {r.status !== "IN_REVIEW" && (
                  <ActionDialog
                    label={
                      <>
                        <AlertTriangle aria-hidden className="size-4" /> Escalate
                      </>
                    }
                    buttonClass="btn btn-secondary w-full"
                    title="Escalate for a second review"
                    description="Marks the report In review and moves it to the top of the queue."
                    confirmLabel="Escalate"
                    endpoint={endpoint}
                    method="PATCH"
                    body={{ action: "escalate" }}
                    field={{ name: "note", label: "Why it needs a second look (internal)" }}
                  />
                )}
                <ActionDialog
                  label={
                    <>
                      <Ban aria-hidden className="size-4" /> Reject
                    </>
                  }
                  buttonClass="btn btn-secondary w-full"
                  title="Reject this report"
                  description="The reporter sees the reason when they track the report. Keep it short and respectful."
                  confirmLabel="Reject"
                  danger
                  endpoint={endpoint}
                  method="PATCH"
                  body={{ action: "reject" }}
                  field={{ name: "reason", label: "Reason (shown to the reporter)", placeholder: "This names a private individual, which we cannot publish." }}
                />
              </>
            )}
            {r.status === "PUBLISHED" && (
              <ActionDialog
                label={
                  <>
                    <Send aria-hidden className="size-4" /> Refer to police
                  </>
                }
                buttonClass="btn btn-primary w-full"
                title="Refer to police"
                description="The report appears in the police viewer with your note. The reporter's identity, alias, contact and tracking code are never shared. The post stays published."
                confirmLabel="Refer"
                endpoint={`${endpoint}/refer`}
                method="POST"
                field={{ name: "note", label: "Note for police", placeholder: "Several similar reviewed reports from this area in the last two weeks." }}
              />
            )}
            {isPublic && (
              <ActionDialog
                label={
                  <>
                    <Undo2 aria-hidden className="size-4" /> Unpublish
                  </>
                }
                buttonClass="btn btn-secondary w-full"
                title="Unpublish this post"
                description="Removes it from the feed, search and map counts immediately and returns it to the queue."
                confirmLabel="Unpublish"
                danger
                endpoint={endpoint}
                method="PATCH"
                body={{ action: "unpublish" }}
                field={{ name: "reason", label: "Reason (internal)" }}
              />
            )}
            {!r.deletedAt && (
              <ActionDialog
                label={
                  <>
                    <Trash2 aria-hidden className="size-4" /> Delete
                  </>
                }
                buttonClass="btn btn-secondary w-full text-danger-ink"
                title="Delete this report"
                description="Hides it everywhere, including from the reporter's tracking page. The audit history is kept."
                confirmLabel="Delete"
                danger
                endpoint={endpoint}
                method="PATCH"
                body={{ action: "delete" }}
                field={{ name: "reason", label: "Reason (internal)" }}
                redirectTo="/admin/queue"
              />
            )}
          </div>
          {item.referrals.length > 0 && (
            <div className="space-y-2 border-t border-edge pt-3">
              <h3 className="text-sm font-semibold text-ink">Police referrals</h3>
              {item.referrals.map((x) => (
                <p key={x.id} className="text-sm text-muted">
                  {formatDate(x.createdAt, true)} by {x.by}: {x.policeStatus.replace("_", " ").toLowerCase()}. “{x.note}”
                </p>
              ))}
            </div>
          )}
        </Section>
      </aside>
    </div>
  );
}

/** Edit-for-safety then publish (FR-33, AC-03, AC-04). */
function PublishForm({ item, categories, areas }: Props) {
  const { report: r, analysis: ai } = item;
  const [title, setTitle] = useState(r.title);
  const [summary, setSummary] = useState(r.publishedSummary ?? ai?.summary ?? "");
  const [description, setDescription] = useState(r.description);
  const [category, setCategory] = useState(r.category.slug);
  const [area, setArea] = useState(r.area.slug);
  const [removeImage, setRemoveImage] = useState(false);
  const { run, busy, errors } = useAction();
  const blockers = publicationBlockers(`${title}\n${summary}\n${description}`, ai?.flags ?? []);
  const serverBlockers = errors.blockers ?? [];

  async function submit(e: FormEvent) {
    e.preventDefault();
    await run(`/api/admin/reports/${r.id}`, "PATCH", { action: "publish", title, publishedSummary: summary, description, category, area, removeImage });
  }

  const redactAll = () => {
    setTitle(redactPersonalData(title));
    setSummary(redactPersonalData(summary));
    setDescription(redactPersonalData(description));
  };

  const fieldErr = (k: string) =>
    errors.fields[k] ? (
      <p id={`pub-${k}-err`} className="field-error">
        {errors.fields[k]}
      </p>
    ) : null;
  const aria = (k: string) => ({ "aria-invalid": errors.fields[k] ? true : undefined, "aria-describedby": errors.fields[k] ? `pub-${k}-err` : undefined });

  return (
    <section aria-labelledby="pub-h" className="card space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="pub-h" className="flex items-center gap-2 font-bold text-ink">
          <ShieldAlert aria-hidden className="size-5 text-brand" /> Edit for safety and publish
        </h2>
        <button type="button" onClick={redactAll} className="btn btn-secondary">
          <Eraser aria-hidden className="size-4" /> Redact detected personal data
        </button>
      </div>
      <p className="text-sm text-muted">
        Use awareness language (“a concern was reported…”). Remove names, phone numbers, addresses, vehicle numbers and anything stated as proven guilt. The public sees the title, summary and
        description below under the reporter&apos;s alias only.
      </p>
      <form onSubmit={submit} noValidate className="space-y-3">
        <div>
          <label htmlFor="pub-title" className="label">
            Public title
          </label>
          <input id="pub-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} {...aria("title")} />
          {fieldErr("title")}
        </div>
        <div>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <label htmlFor="pub-summary" className="label">
              Public summary (shown on cards)
            </label>
            {ai && summary !== ai.summary && (
              <button type="button" onClick={() => setSummary(ai.summary)} className="mb-1 text-xs font-semibold text-brand hover:underline">
                Use AI suggestion
              </button>
            )}
          </div>
          <textarea id="pub-summary" className="input min-h-20" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={400} {...aria("publishedSummary")} />
          {fieldErr("publishedSummary")}
        </div>
        <div>
          <label htmlFor="pub-desc" className="label">
            Public description
          </label>
          <textarea id="pub-desc" className="input min-h-40" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={3000} {...aria("description")} />
          {fieldErr("description")}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <label htmlFor="pub-cat" className="label">
                Category
              </label>
              {ai?.suggestedCategorySlug && ai.suggestedCategorySlug !== category && categories.some((c) => c.slug === ai.suggestedCategorySlug) && (
                <button type="button" onClick={() => setCategory(ai.suggestedCategorySlug!)} className="mb-1 text-xs font-semibold text-brand hover:underline">
                  Use AI suggestion
                </button>
              )}
            </div>
            <select id="pub-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value)} {...aria("category")}>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                  {c.isActive ? "" : " (inactive)"}
                </option>
              ))}
            </select>
            {fieldErr("category")}
          </div>
          <div>
            <label htmlFor="pub-area" className="label">
              Area
            </label>
            <select id="pub-area" className="input" value={area} onChange={(e) => setArea(e.target.value)} {...aria("area")}>
              {areas.map((a) => (
                <option key={a.slug} value={a.slug}>
                  {a.name}
                  {a.isActive ? "" : " (inactive)"}
                </option>
              ))}
            </select>
            {fieldErr("area")}
          </div>
        </div>
        {r.imagePath && (
          <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
            <input type="checkbox" className="size-5 accent-brand" checked={removeImage} onChange={(e) => setRemoveImage(e.target.checked)} />
            Remove the image before publishing (faces, number plates, house fronts, documents)
          </label>
        )}

        {(blockers.length > 0 || serverBlockers.length > 0) && (
          <div role="status" className="rounded-xl bg-danger/[0.07] p-3 text-sm ring-1 ring-danger/45">
            <p className="flex items-center gap-2 font-semibold text-danger-ink">
              <ShieldAlert aria-hidden className="size-4" /> Publishing is blocked until these are edited out
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted marker:text-danger-ink">
              {[...new Set([...blockers, ...serverBlockers])].map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        )}
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={busy || blockers.length > 0}>
          <CheckCircle2 aria-hidden className="size-4" /> {busy ? "Publishing…" : "Publish awareness post"}
        </button>
      </form>
    </section>
  );
}
