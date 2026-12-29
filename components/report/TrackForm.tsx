"use client";

import { TrackingCode } from "@/components/ui/TrackingCode";
import { FormAlert } from "@/components/ui/FormAlert";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, RotateCw, Search, Send, ShieldAlert } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { normaliseTrackingCode } from "@/lib/validation-report";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { localModerate } from "@/lib/ai/local";

interface Tracked {
  trackingCode: string;
  status: string;
  statusLabel: string;
  statusMessage: string;
  title: string;
  category: string;
  area: string;
  submittedAt: string;
  updatedAt: string;
  rejectionReason: string | null;
  moderatorNote: string | null;
  postId: string | null;
  editable: { title: string; description: string } | null;
}

const BAD_CODE = "That does not look like a tracking code. It looks like CW-ABCD-1234 and never contains the letters I or O, or the digits 0 or 1.";

type Outcome = { report: Tracked } | { error: string };

async function fetchTracked(raw: string): Promise<Outcome> {
  const code = normaliseTrackingCode(raw);
  if (!code) return { error: BAD_CODE };
  const res = await apiFetch<{ report: Tracked }>(`/api/reports/track/${encodeURIComponent(code)}`, { cache: "no-store" });
  return res.ok ? { report: res.data.report } : { error: res.error.error };
}

export function TrackForm() {
  const urlCode = useSearchParams().get("code") ?? "";
  const [code, setCode] = useState(urlCode);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Tracked | null>(null);
  const [pending, setPending] = useState(Boolean(urlCode));
  const resultRef = useRef<HTMLDivElement>(null);
  /** Only the newest lookup may change the page, however slowly an older one answers. */
  const latest = useRef(0);
  /** The address code that has been looked up already. */
  const done = useRef<string | null>(null);

  const lookup = useCallback(async (raw: string) => {
    const mine = ++latest.current;
    setPending(true);
    setError(null);
    const outcome = await fetchTracked(raw);
    if (mine !== latest.current) return;
    setPending(false);
    if ("error" in outcome) {
      setReport(null);
      setError(outcome.error);
      return;
    }
    setCode(outcome.report.trackingCode);
    setReport(outcome.report);
    requestAnimationFrame(() => resultRef.current?.focus({ preventScroll: true }));
  }, []);

  // A ?code=… address (from the submit screen, a bookmark or the back button) is looked up straight away.
  useEffect(() => {
    if (!urlCode || done.current === urlCode) return;
    const timer = setTimeout(() => {
      done.current = urlCode;
      setCode(urlCode);
      void lookup(urlCode);
    }, 0);
    return () => clearTimeout(timer);
  }, [urlCode, lookup]);

  // Next.js keeps this page in memory after leaving it. Coming back checks the status again.
  useEffect(
    () => () => {
      done.current = null;
    },
    [],
  );

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const normalised = normaliseTrackingCode(code);
    if (!normalised) {
      latest.current++; // an earlier lookup must not replace this message
      setPending(false);
      setReport(null);
      setError(code.trim() ? BAD_CODE : "Enter your tracking code first.");
      return;
    }
    done.current = normalised;
    // Keeps the code in the address without reloading the page and losing the result.
    window.history.replaceState(null, "", `?code=${encodeURIComponent(normalised)}`);
    void lookup(normalised);
  }

  return (
    <div className="space-y-5">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="code" className="label">
            Tracking code
          </label>
          <input
            id="code"
            className="input tone-violet min-h-14 border-2 border-(--tone)/40 font-display text-xl font-extrabold tracking-wide text-(--tone-deep) uppercase placeholder:font-semibold focus:border-(--tone) focus:ring-(--tone)/25"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="CW-ABCD-1234"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "code-error" : undefined}
          />
        </div>
        <button type="submit" className="btn tone-fill tone-violet min-h-14" disabled={pending}>
          <Search aria-hidden className="size-4" />
          {pending ? "Checking…" : "Check status"}
        </button>
      </form>
      {error && (
        <FormAlert id="code-error">
          {error}
        </FormAlert>
      )}

      {report && (
        <div ref={resultRef} tabIndex={-1} className="tile tone-violet p-4 focus:outline-none sm:p-5" aria-live="polite">
          <div className="mb-4">
            <p className="mb-1.5 text-sm font-semibold tone-ink">Tracking ID</p>
            <TrackingCode key={report.trackingCode} code={report.trackingCode} size="lg" />
          </div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="section-title min-w-0 text-ink">{report.title}</h2>
            <StatusBadge status={report.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {report.category} · {report.area} · submitted {formatDate(report.submittedAt)}
          </p>
          <Steps status={report.status} />
          <p className="mt-4 text-lg font-semibold text-ink">{report.statusMessage}</p>
          {report.moderatorNote && (
            <p className="mt-3 rounded-lg bg-violet-500/10 px-3 py-2 text-sm text-violet-800 ring-1 ring-violet-500/30">
              <strong>Moderator note:</strong> {report.moderatorNote}
            </p>
          )}
          {report.editable && (
            <ResubmitForm
              code={report.trackingCode}
              initial={report.editable}
              onDone={(updated) => {
                setReport(updated);
                requestAnimationFrame(() => resultRef.current?.focus());
              }}
            />
          )}
          {report.rejectionReason && (
            <p className="mt-3 rounded-lg bg-surface px-3 py-2 text-sm text-ink ring-1 ring-edge">
              <strong>Reason:</strong> {report.rejectionReason}
            </p>
          )}
          {report.postId && (
            <Link href={`/posts/${report.postId}`} className="btn btn-secondary mt-4">
              View the published post
            </Link>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">Last updated {formatDate(report.updatedAt, true)}</p>
            <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void lookup(report.trackingCode)}>
              <RotateCw aria-hidden className="size-4" /> {pending ? "Checking…" : "Check again"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Received, moderator review, decision. */
function Steps({ status }: { status: string }) {
  const decided = ["PUBLISHED", "REFERRED", "REJECTED"].includes(status);
  const at = decided ? 3 : status === "PENDING" ? 1 : 2;
  const steps = ["Received", status === "CHANGES_REQUESTED" ? "Changes needed" : "Moderator review", !decided ? "Decision" : status === "REJECTED" ? "Not published" : "Published"];
  return (
    <ol aria-label="Progress" className="mt-4 flex flex-wrap gap-2">
      {steps.map((label, i) => {
        const past = i < at;
        const current = i === at && !decided;
        return (
          <li key={i} aria-current={current ? "step" : undefined} className={`min-w-min flex-1 border-t-4 pt-2 ${past || current ? "border-(--tone)" : "border-(--tone)/25"}`}>
            <span className={`flex items-start gap-1.5 text-sm leading-snug font-semibold ${past || current ? "text-ink" : "text-muted"}`}>
              {past && <Check aria-hidden className="mt-0.5 size-4 shrink-0 tone-ink" strokeWidth={3} />}
              <span className="min-w-0">
                {label}
                <span className="sr-only">{past ? " (done)" : current ? " (now)" : " (not yet)"}</span>
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Edit and resubmit after a moderator asked for changes (SRS 5.2). */
function ResubmitForm({ code, initial, onDone }: { code: string; initial: { title: string; description: string }; onDone: (r: Tracked) => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const warnings = localModerate(`${title}\n${description}`).flags;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    const res = await apiFetch<{ report: Tracked; message: string }>(`/api/reports/track/${encodeURIComponent(code)}`, { method: "PATCH", json: { title, description } });
    setBusy(false);
    if (!res.ok) {
      setErrors({ ...(res.error.fieldErrors ?? {}), _: res.error.error });
      return;
    }
    toast(res.data.message);
    onDone(res.data.report);
  }

  return (
    <form onSubmit={submit} noValidate className="mt-4 space-y-3 border-t border-edge pt-4">
      <h3 className="card-title text-ink">Edit and resubmit</h3>
      <div>
        <label htmlFor="rs-title" className="label">
          Title
        </label>
        <input id="rs-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} aria-invalid={errors.title ? true : undefined} aria-describedby={errors.title ? "rs-title-error" : undefined} />
        {errors.title && (
          <p id="rs-title-error" className="field-error">
            {errors.title}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="rs-desc" className="label">
          What did you notice?
        </label>
        <textarea id="rs-desc" className="input min-h-36" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={3000} aria-invalid={errors.description ? true : undefined} aria-describedby={errors.description ? "rs-desc-error" : undefined} />
        {errors.description && (
          <p id="rs-desc-error" className="field-error">
            {errors.description}
          </p>
        )}
      </div>
      {warnings.length > 0 && (
        <div role="status" className="rounded-xl bg-amber-500/10 p-3 text-sm text-muted ring-1 ring-amber-500/40">
          <p className="flex items-center gap-2 font-semibold text-amber-800">
            <ShieldAlert aria-hidden className="size-4" /> Please remove identifying details
          </p>
          <ul className="mt-1 list-disc pl-5">
            {warnings.map((w) => (
              <li key={w.detail}>{w.detail}</li>
            ))}
          </ul>
        </div>
      )}
      {errors._ && (
        <FormAlert>
          {errors._}
        </FormAlert>
      )}
      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={busy}>
        <Send aria-hidden className="size-4" /> {busy ? "Sending…" : "Resubmit for review"}
      </button>
    </form>
  );
}