import { Suspense } from "react";
import type { Metadata } from "next";
import { RoleGate } from "@/components/auth/RoleGate";
import { PushToggle } from "@/components/push/PushToggle";
import { SosBoard } from "@/components/sos/SosBoard";

export const metadata: Metadata = { title: "SOS alerts", robots: { index: false } };

/** SOS alerts for admins and police. */
export default function SosPage() {
  return (
    <div className="w-full space-y-4 px-2 py-4 sm:px-3 sm:py-6">
      <Suspense fallback={<div aria-busy="true" aria-label="Loading" className="card h-48" />}>
        <RoleGate roles={["ADMIN", "POLICE"]} loginNext="/sos">
          <header>
            <h1 className="page-title text-ink">SOS alerts</h1>
            <p className="text-base text-muted">People who pressed the SOS button. Turn on phone notifications to be alerted while CrimeWatch is closed.</p>
          </header>
          <PushToggle />
          <SosBoard />
        </RoleGate>
      </Suspense>
    </div>
  );
}