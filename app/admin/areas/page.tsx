import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getConcernThresholds } from "@/lib/concern";
import { formatDate } from "@/lib/format";
import { RecordForm, type FieldSpec } from "@/components/admin/RecordForm";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { SourceBadge } from "@/components/admin/RiskBadge";

export const metadata: Metadata = { title: "Areas and insights" };

const areaFields: FieldSpec[] = [
  { name: "name", label: "Name", type: "text", maxLength: 60 },
  { name: "slug", label: "URL slug", type: "text", maxLength: 60, hint: "Lowercase letters, numbers and dashes." },
  { name: "latitude", label: "Centre latitude", type: "number", step: 0.0001 },
  { name: "longitude", label: "Centre longitude", type: "number", step: 0.0001 },
  { name: "radiusMeters", label: "Radius (metres)", type: "number", step: 50, min: 200, max: 5000, hint: "The shaded circle on the map. Never an incident location." },
  { name: "isActive", label: "Active (shown in filters, the report form and the map)", type: "checkbox" },
  { name: "description", label: "Short description", type: "textarea", maxLength: 300 },
];

const thresholdFields: FieldSpec[] = [
  { name: "moderate", label: "Moderate from score", type: "number", step: 0.5, min: 0.5 },
  { name: "high", label: "High from score", type: "number", step: 0.5, min: 0.5 },
  { name: "critical", label: "Critical from score", type: "number", step: 0.5, min: 0.5 },
  { name: "windowDays", label: "Default window", type: "select", options: [7, 30, 90].map((d) => ({ value: String(d), label: `${d} days` })) },
];

interface InsightContent {
  patterns: string[];
  recommendations: string[];
}

export default async function AdminAreasPage() {
  const [areas, thresholds, insights] = await Promise.all([
    db.area.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { reports: true } } } }),
    getConcernThresholds(),
    db.areaInsight.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  const insightFor = (areaId: string) => {
    const mine = insights.filter((i) => i.areaId === areaId);
    return { latest: mine[0] ?? null, approved: mine.find((i) => i.approved) ?? null };
  };
  const parse = (s: string): InsightContent => {
    try {
      return JSON.parse(s) as InsightContent;
    } catch {
      return { patterns: [], recommendations: [] };
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-3 py-6 sm:px-4">
      <h1 className="text-2xl font-bold text-ink">Areas and insights</h1>

      <section aria-labelledby="thr-h" className="card space-y-3 p-4 sm:p-5">
        <h2 id="thr-h" className="font-bold text-ink">
          Concern-level thresholds
        </h2>
        <p className="text-sm text-muted">Score = reviewed reports in the window × category severity weight. Levels update on the map immediately.</p>
        <RecordForm
          fields={thresholdFields}
          initial={{ moderate: thresholds.moderate, high: thresholds.high, critical: thresholds.critical, windowDays: String(thresholds.windowDays) }}
          endpoint="/api/admin/settings"
          method="PATCH"
          submitLabel="Save thresholds"
        />
      </section>

      <section aria-labelledby="add-area" className="card space-y-3 p-4 sm:p-5">
        <h2 id="add-area" className="font-bold text-ink">
          Add an area
        </h2>
        <RecordForm
          fields={areaFields}
          initial={{ name: "", slug: "", latitude: 9.98, longitude: 76.28, radiusMeters: 1000, isActive: true, description: "" }}
          endpoint="/api/admin/areas"
          method="POST"
          submitLabel="Add area"
          resetOnSuccess
        />
      </section>

      <section aria-labelledby="areas-h" className="space-y-3">
        <h2 id="areas-h" className="text-lg font-bold text-ink">
          Areas ({areas.length})
        </h2>
        <ul className="space-y-3">
          {areas.map((a) => {
            const { latest, approved } = insightFor(a.id);
            const shown = latest ? parse(latest.content) : null;
            return (
              <li key={a.id} className="card space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-ink">
                      {a.name} {!a.isActive && <span className="text-xs font-normal text-danger-ink">(inactive)</span>}
                    </h3>
                    <p className="text-xs text-faint">
                      {a._count.reports} reports · {a.latitude.toFixed(4)}, {a.longitude.toFixed(4)} · {a.radiusMeters} m
                    </p>
                  </div>
                  <Link href={`/areas/${a.slug}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">
                    Public page
                  </Link>
                </div>

                <div className="space-y-2 rounded-xl bg-tint p-3 ring-1 ring-edge">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-ink">AI area insight (FR-39)</h4>
                    {latest && (
                      <div className="flex flex-wrap items-center gap-2">
                        <SourceBadge source={latest.source} />
                        <span className={`text-xs font-semibold ${latest.approved ? "text-emerald-800" : "text-amber-800"}`}>{latest.approved ? "Approved, public" : "Draft, not public"}</span>
                      </div>
                    )}
                  </div>
                  {shown ? (
                    <div className="space-y-1 text-sm text-muted">
                      <p className="text-xs text-faint">Drafted {formatDate(latest!.createdAt, true)}</p>
                      <ul className="list-disc pl-5">
                        {shown.patterns.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                      <p className="font-semibold text-ink">Recommendations</p>
                      <ul className="list-disc pl-5">
                        {shown.recommendations.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                      {approved && approved.id !== latest!.id && <p className="text-xs text-faint">An earlier insight from {formatDate(approved.approvedAt ?? approved.createdAt)} is public until you approve this one.</p>}
                    </div>
                  ) : (
                    <p className="text-sm text-muted">No insight yet.</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <ActionDialog
                      label={latest ? "Draft a new insight" : "Draft insight"}
                      title={`Draft an insight for ${a.name}?`}
                      description="Built only from reviewed, published report summaries (Claude if configured, otherwise local analysis). It stays private until you approve it."
                      confirmLabel="Draft insight"
                      endpoint="/api/admin/insights"
                      method="POST"
                      body={{ area: a.slug }}
                    />
                    {latest && !latest.approved && (
                      <ActionDialog
                        label="Approve and publish"
                        buttonClass="btn btn-primary"
                        title="Show this insight on the area page?"
                        description="Check it reads as awareness information, names nobody and makes no claims of guilt."
                        confirmLabel="Approve"
                        endpoint={`/api/admin/insights/${latest.id}`}
                        method="PATCH"
                        body={{ action: "approve" }}
                      />
                    )}
                    {approved && (
                      <ActionDialog
                        label="Withdraw public insight"
                        title="Withdraw the public insight?"
                        confirmLabel="Withdraw"
                        endpoint={`/api/admin/insights/${approved.id}`}
                        method="PATCH"
                        body={{ action: "unapprove" }}
                      />
                    )}
                  </div>
                </div>

                <details>
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">Edit area</summary>
                  <div className="pt-2">
                    <RecordForm
                      fields={areaFields}
                      initial={{ name: a.name, slug: a.slug, latitude: a.latitude, longitude: a.longitude, radiusMeters: a.radiusMeters, isActive: a.isActive, description: a.description }}
                      endpoint={`/api/admin/areas/${a.id}`}
                      method="PATCH"
                      submitLabel="Save area"
                    />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
