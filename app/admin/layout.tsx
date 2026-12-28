import { Suspense } from "react";
import { RoleGate } from "@/components/auth/RoleGate";
import { AdminNav } from "@/components/admin/AdminNav";

function AdminSkeleton() {
  return (
    <div aria-hidden className="mx-auto max-w-[96rem] space-y-4 px-2 py-8">
      <div className="h-8 w-64 animate-pulse rounded-lg bg-tint" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-tint" />
        ))}
      </div>
    </div>
  );
}

/** Every /admin page is gated to ADMIN on the server (also enforced in proxy.ts). */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <RoleGate roles={["ADMIN"]} loginNext="/admin">
        <AdminNav />
        {children}
      </RoleGate>
    </Suspense>
  );
}
