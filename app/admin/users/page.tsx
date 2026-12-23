import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLES } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { RecordForm, type FieldSpec } from "@/components/admin/RecordForm";
import { ActionDialog } from "@/components/admin/ActionDialog";

export const metadata: Metadata = { title: "Users" };

const ROLE_LABEL: Record<string, string> = { USER: "Citizen", ADMIN: "Admin", POLICE: "Police viewer" };

const createFields: FieldSpec[] = [
  { name: "name", label: "Full name (private)", type: "text", maxLength: 60 },
  { name: "email", label: "Email", type: "email", maxLength: 254 },
  { name: "password", label: "Temporary password", type: "password", hint: "At least 10 characters. Share it with the person securely." },
  { name: "role", label: "Role", type: "select", options: ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] ?? r })) },
];

export default async function AdminUsersPage() {
  const me = await getCurrentUser();
  const users = await db.user.findMany({
    where: { NOT: { email: { endsWith: "@deleted.invalid" } } },
    orderBy: [{ role: "asc" }, { createdAt: "desc" }],
    select: { id: true, name: true, email: true, alias: true, role: true, isActive: true, createdAt: true, _count: { select: { reports: true, comments: true } } },
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-3 py-6 sm:px-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">Users</h1>
        <p className="text-sm text-muted">Police and admin accounts are created here; nobody can self-register for them. Names and emails are visible to admins only.</p>
      </div>

      <section aria-labelledby="new-user" className="card space-y-3 p-4 sm:p-5">
        <h2 id="new-user" className="font-bold text-ink">
          Create an account
        </h2>
        <RecordForm fields={createFields} initial={{ name: "", email: "", password: "", role: "POLICE" }} endpoint="/api/admin/users" method="POST" submitLabel="Create account" resetOnSuccess />
      </section>

      <section aria-labelledby="users-h" className="space-y-3">
        <h2 id="users-h" className="text-lg font-bold text-ink">
          Accounts ({users.length})
        </h2>
        <ul className="space-y-3">
          {users.map((u) => {
            const self = u.id === me?.id;
            return (
              <li key={u.id} className="card space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">
                      {u.alias} {self && <span className="text-xs font-normal text-brand">(you)</span>}
                    </p>
                    <p className="text-sm break-all text-muted">
                      {u.name} · {u.email}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-tint px-2.5 py-0.5 text-xs font-semibold text-ink ring-1 ring-edge-strong">{ROLE_LABEL[u.role] ?? u.role}</span>
                    {!u.isActive && <span className="rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger-ink ring-1 ring-danger/50">Deactivated</span>}
                  </div>
                </div>
                <p className="text-xs text-faint">
                  Joined {formatDate(u.createdAt)} · {u._count.reports} linked reports · {u._count.comments} comments
                </p>
                {!self && (
                  <div className="flex flex-wrap gap-2">
                    {ROLES.filter((r) => r !== u.role).map((r) => (
                      <ActionDialog
                        key={r}
                        label={`Make ${ROLE_LABEL[r]?.toLowerCase()}`}
                        title={`Change ${u.alias} to ${ROLE_LABEL[r]}?`}
                        description="Their current sessions end so the new permissions apply immediately."
                        confirmLabel="Change role"
                        endpoint={`/api/admin/users/${u.id}`}
                        method="PATCH"
                        body={{ role: r }}
                      />
                    ))}
                    <ActionDialog
                      label={u.isActive ? "Deactivate" : "Reactivate"}
                      title={u.isActive ? `Deactivate ${u.alias}?` : `Reactivate ${u.alias}?`}
                      description={u.isActive ? "They are signed out and cannot log in. Their content stays." : "They can log in again."}
                      confirmLabel={u.isActive ? "Deactivate" : "Reactivate"}
                      danger={u.isActive}
                      endpoint={`/api/admin/users/${u.id}`}
                      method="PATCH"
                      body={{ isActive: !u.isActive }}
                    />
                    <ActionDialog
                      label="Delete personal data"
                      buttonClass="btn btn-secondary text-danger-ink"
                      title={`Delete ${u.alias}'s personal data?`}
                      description="Erases their name, email and password and signs them out (NFR-13). Their reports become anonymous and any contact details on them are erased. Posts and comments stay under the anonymous alias. This cannot be undone."
                      confirmLabel="Delete personal data"
                      danger
                      endpoint={`/api/admin/users/${u.id}`}
                      method="DELETE"
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
