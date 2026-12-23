import type { Metadata } from "next";
import Link from "next/link";
import { AUDIT_PAGE_SIZE, getAuditLog } from "@/lib/queries/admin";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Audit log" };

const TARGETS = ["REPORT", "COMMENT", "FLAG", "ALERT", "AREA", "CATEGORY", "TIP", "USER", "REFERRAL", "SETTING", "INSIGHT"];

function detailText(d: Record<string, unknown>): string {
  return Object.entries(d)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ");
}

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const page = Math.max(1, Math.min(1000, Number.parseInt(one(sp.page), 10) || 1));
  const action = /^[A-Z_]{1,60}$/.test(one(sp.action)) ? one(sp.action) : "";
  const targetType = TARGETS.includes(one(sp.target)) ? one(sp.target) : "";
  const log = await getAuditLog({ page, action, targetType });
  const pages = Math.max(1, Math.ceil(log.total / AUDIT_PAGE_SIZE));
  const href = (p: number) => `/admin/audit?${new URLSearchParams({ ...(action ? { action } : {}), ...(targetType ? { target: targetType } : {}), page: String(p) })}`;
  const targetHref = (t: string, id: string | null) => (id && t === "REPORT" ? `/admin/queue/${id}` : null);

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-6 sm:px-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">Activity log</h1>
        <p className="text-sm text-muted">Everything admins and police have done. Entries cannot be edited or deleted.</p>
      </div>
      <form method="get" className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="space-y-1">
          <span className="text-sm font-semibold text-ink">Action</span>
          <select name="action" defaultValue={action} className="input">
            <option value="">All actions</option>
            {log.actions.map((a) => (
              <option key={a} value={a}>
                {a.replaceAll("_", " ").toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-sm font-semibold text-ink">Target</span>
          <select name="target" defaultValue={targetType} className="input">
            <option value="">All targets</option>
            {TARGETS.map((t) => (
              <option key={t} value={t}>
                {t.toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary">
          Filter
        </button>
      </form>

      <p className="text-sm text-muted">{log.total} entries</p>
      <ul aria-label="Activity, newest first" className="card divide-y divide-edge px-4">
        {log.rows.map((r) => {
          const link = targetHref(r.targetType, r.targetId);
          const target = `${r.targetType.toLowerCase()} ${r.targetId?.slice(-6) ?? ""}`;
          const details = detailText(r.details);
          return (
            <li key={r.id} className="space-y-0.5 py-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-semibold text-ink">{r.action.replaceAll("_", " ").toLowerCase()}</span>
                <time dateTime={r.createdAt} className="text-xs text-faint">
                  {formatDate(r.createdAt, true)}
                </time>
              </div>
              <p className="text-muted">
                by {r.actor}, {link ? <Link href={link} className="text-brand hover:underline">{target}</Link> : target}
              </p>
              {details && <p className="text-xs break-words text-faint">{details}</p>}
            </li>
          );
        })}
      </ul>
      <nav aria-label="Audit pages" className="flex items-center justify-between gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className="btn btn-secondary">
            Newer
          </Link>
        ) : (
          <span />
        )}
        <span className="text-sm text-muted">
          Page {page} of {pages}
        </span>
        {page < pages ? (
          <Link href={href(page + 1)} className="btn btn-secondary">
            Older
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  );
}
