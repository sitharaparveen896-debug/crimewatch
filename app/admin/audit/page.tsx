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
        <h1 className="text-2xl font-bold text-ink">Audit log</h1>
        <p className="text-sm text-muted">Append-only record of every moderation and admin action (Section 9 rule 7). Entries cannot be edited or deleted.</p>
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
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <caption className="sr-only">Audit entries, newest first</caption>
          <thead className="border-b border-edge text-xs text-faint">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">
                When
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Action
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                By
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Details
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge">
            {log.rows.map((r) => {
              const link = targetHref(r.targetType, r.targetId);
              return (
                <tr key={r.id} className="align-top">
                  <td className="px-4 py-3 whitespace-nowrap text-muted">
                    <time dateTime={r.createdAt}>{formatDate(r.createdAt, true)}</time>
                  </td>
                  <td className="px-4 py-3 font-semibold text-ink">
                    {r.action.replaceAll("_", " ").toLowerCase()}
                    <span className="block text-xs font-normal text-faint">
                      {link ? (
                        <Link href={link} className="text-brand hover:underline">
                          {r.targetType.toLowerCase()} {r.targetId?.slice(-6)}
                        </Link>
                      ) : (
                        <>
                          {r.targetType.toLowerCase()} {r.targetId?.slice(-6)}
                        </>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted">{r.actor}</td>
                  <td className="px-4 py-3 break-words text-muted">{detailText(r.details) || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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
