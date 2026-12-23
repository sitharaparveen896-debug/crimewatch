import type { Metadata } from "next";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { ALERT_SEVERITIES } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { RecordForm, type FieldSpec } from "@/components/admin/RecordForm";
import { toLocalInput } from "@/lib/datetime";
import { ActionDialog } from "@/components/admin/ActionDialog";

export const metadata: Metadata = { title: "Manage alerts" };

const SEVERITY_LABEL: Record<string, string> = { INFO: "Advisory", WARNING: "Warning", CRITICAL: "Critical" };

export default async function AdminAlertsPage() {
  await io();
  const now = new Date();
  const [alerts, areas] = await Promise.all([
    db.alert.findMany({ orderBy: [{ expiresAt: "desc" }], take: 100, include: { area: { select: { name: true, slug: true } }, createdBy: { select: { alias: true } } } }),
    db.area.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
  ]);
  const fields: FieldSpec[] = [
    { name: "title", label: "Title", type: "text", maxLength: 120, wide: true },
    { name: "body", label: "Message", type: "textarea", maxLength: 1000, hint: "Practical guidance. No names, no unverified claims stated as fact." },
    { name: "severity", label: "Severity", type: "select", options: ALERT_SEVERITIES.map((s) => ({ value: s, label: SEVERITY_LABEL[s] ?? s })) },
    { name: "area", label: "Area", type: "select", options: [{ value: "", label: "City-wide" }, ...areas.map((a) => ({ value: a.slug, label: a.name }))] },
    { name: "startsAt", label: "Starts", type: "datetime", hint: "Leave empty to start now." },
    { name: "expiresAt", label: "Expires", type: "datetime", hint: "Expired alerts hide automatically." },
  ];
  const weekAhead = new Date(now.getTime() + 7 * 86_400_000);
  const status = (a: (typeof alerts)[number]) => (a.expiresAt <= now ? "Expired" : a.startsAt > now ? "Scheduled" : "Active");

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-3 py-6 sm:px-4">
      <h1 className="text-2xl font-bold text-ink">Alerts</h1>
      <section aria-labelledby="new-alert" className="card space-y-3 p-4 sm:p-5">
        <h2 id="new-alert" className="font-bold text-ink">
          Publish an alert
        </h2>
        <p className="text-sm text-muted">Active alerts appear on the home page, the map and area pages until they expire (FR-29).</p>
        <RecordForm
          fields={fields}
          initial={{ title: "", body: "", severity: "INFO", area: "", startsAt: "", expiresAt: toLocalInput(weekAhead) }}
          endpoint="/api/admin/alerts"
          method="POST"
          submitLabel="Publish alert"
          resetOnSuccess
        />
      </section>

      <section aria-labelledby="all-alerts" className="space-y-3">
        <h2 id="all-alerts" className="text-lg font-bold text-ink">
          All alerts
        </h2>
        <ul className="space-y-3">
          {alerts.map((a) => {
            const s = status(a);
            return (
              <li key={a.id} className="card space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="min-w-0 font-semibold text-ink">{a.title}</h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${s === "Active" ? "bg-emerald-500/10 text-emerald-800 ring-emerald-500/30" : s === "Scheduled" ? "bg-sky-500/10 text-sky-800 ring-sky-500/30" : "bg-tint text-muted ring-edge"}`}
                  >
                    {s}
                  </span>
                </div>
                <p className="text-sm text-muted">{a.body}</p>
                <p className="text-xs text-faint">
                  {SEVERITY_LABEL[a.severity] ?? a.severity} · {a.area?.name ?? "City-wide"} · {formatDate(a.startsAt, true)} to {formatDate(a.expiresAt, true)} · by {a.createdBy.alias}
                </p>
                <details className="group">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">Edit</summary>
                  <div className="pt-2">
                    <RecordForm
                      fields={fields}
                      initial={{ title: a.title, body: a.body, severity: a.severity, area: a.area?.slug ?? "", startsAt: toLocalInput(a.startsAt), expiresAt: toLocalInput(a.expiresAt) }}
                      endpoint={`/api/admin/alerts/${a.id}`}
                      method="PATCH"
                      submitLabel="Save alert"
                    />
                  </div>
                </details>
                {s !== "Expired" && (
                  <ActionDialog label="End now" title="End this alert now?" description="It stops showing everywhere immediately." confirmLabel="End alert" endpoint={`/api/admin/alerts/${a.id}`} method="DELETE" />
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
