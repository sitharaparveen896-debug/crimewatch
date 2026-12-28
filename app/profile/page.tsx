import { TrackingCode } from "@/components/ui/TrackingCode";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { FileText, LayoutDashboard, ShieldCheck } from "lucide-react";
import { RoleGate } from "@/components/auth/RoleGate";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { ProfileNameForm } from "@/components/profile/ProfileNameForm";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getMyReports } from "@/lib/queries/my-reports";
import { PUBLIC_STATUSES, type ReportStatus } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import type { SessionUser } from "@/lib/auth";

export const metadata: Metadata = { title: "My profile" };

const ROLE_LABEL = { USER: "Citizen", ADMIN: "Admin / moderator", POLICE: "Police viewer" } as const;

async function ProfileContent({ user }: { user: SessionUser }) {
  const reports = await getMyReports(user.id);

  return (
    <div className="space-y-6">
      <section className="card overflow-hidden p-5 sm:p-6" aria-labelledby="identity-heading">
        <div className="hero-card tone-violet -mx-5 -mt-5 flex flex-wrap items-start justify-between gap-4 p-5 text-white sm:-mx-6 sm:-mt-6 sm:p-6">
          <div>
            <h1 id="identity-heading" className="page-title">
              {user.alias}
            </h1>
            <p className="mt-1 max-w-md pr-8 text-sm">
              This alias is the only identity anyone else ever sees. Role: <strong>{ROLE_LABEL[user.role]}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {user.role === "ADMIN" && (
              <Link href="/admin" className="btn btn-primary">
                <LayoutDashboard aria-hidden className="size-4" /> Admin dashboard
              </Link>
            )}
            {user.role === "POLICE" && (
              <Link href="/police" className="btn btn-primary">
                <ShieldCheck aria-hidden className="size-4" /> Police referrals
              </Link>
            )}
            <LogoutButton />
          </div>
        </div>
        <div className="mt-5 grid gap-4">
          <ProfileNameForm initialName={user.name} />
          <p className="text-sm text-muted">
            Email (private): <span className="font-medium text-ink">{user.email}</span>
          </p>
        </div>
      </section>

      <section aria-labelledby="my-reports-heading">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="my-reports-heading" className="section-title text-ink">
            My reports
          </h2>
          <Link href="/report" className="btn btn-secondary">
            Report a concern
          </Link>
        </div>
        {reports.length === 0 ? (
          <div className="card p-8 text-center">
            <FileText aria-hidden className="mx-auto size-10 text-faint" />
            <p className="mt-3 font-medium text-ink">You have not submitted any reports yet.</p>
            <p className="mt-1 text-sm text-muted">Reports you submit while logged in will appear here with their review status.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {reports.map((r) => {
              const isPublic = PUBLIC_STATUSES.includes(r.status as ReportStatus);
              return (
                <li key={r.id} className="card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="card-title text-ink">
                        {isPublic ? (
                          <Link href={`/posts/${r.id}`} className="underline-offset-2 hover:underline">
                            {r.title}
                          </Link>
                        ) : (
                          r.title
                        )}
                      </h3>
                      <p className="mt-0.5 text-sm text-muted">
                        {r.category.name} · {r.area.name} · submitted {formatDate(r.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-muted">
                    Tracking code <TrackingCode code={r.trackingCode} />
                  </p>
                  {r.status === "REJECTED" && r.rejectionReason && (
                    <p className="mt-2 rounded-lg bg-tint px-3 py-2 text-sm text-ink ring-1 ring-edge">
                      <strong>Moderator reason:</strong> {r.rejectionReason}
                    </p>
                  )}
                  {r.status === "CHANGES_REQUESTED" && r.moderatorNote && (
                    <p className="mt-2 rounded-lg bg-violet-500/10 px-3 py-2 text-sm text-violet-800 ring-1 ring-violet-500/30">
                      <strong>Changes requested:</strong> {r.moderatorNote}
                    </p>
                  )}
                  {(r.status === "PENDING" || r.status === "IN_REVIEW") && (
                    <p className="mt-2 text-sm text-muted">Waiting for moderator review. It is not visible publicly yet.</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div aria-hidden className="space-y-4">
      <div className="h-44 animate-pulse rounded-2xl bg-tint" />
      <div className="h-24 animate-pulse rounded-2xl bg-tint" />
      <div className="h-24 animate-pulse rounded-2xl bg-tint" />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
      <Suspense fallback={<ProfileSkeleton />}>
        <RoleGate loginNext="/profile">{(user) => <ProfileContent user={user} />}</RoleGate>
      </Suspense>
    </div>
  );
}
