import { Suspense } from "react";
import { RoleGate } from "@/components/auth/RoleGate";

function PoliceSkeleton() {
  return (
    <div aria-hidden className="mx-auto max-w-5xl space-y-3 px-4 py-8">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-tint" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-2xl bg-tint" />
      ))}
    </div>
  );
}

/** Every /police page is gated to POLICE on the server (also enforced in proxy.ts). */
export default function PoliceLayout({ children }: LayoutProps<"/police">) {
  return (
    <Suspense fallback={<PoliceSkeleton />}>
      <RoleGate roles={["POLICE"]} loginNext="/police">
        {children}
      </RoleGate>
    </Suspense>
  );
}
