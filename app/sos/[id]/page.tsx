import { Suspense } from "react";
import type { Metadata } from "next";
import { RoleGate } from "@/components/auth/RoleGate";
import { SosLive } from "@/components/sos/SosBoard";

export const metadata: Metadata = { title: "SOS alert", robots: { index: false } };

async function Alert({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RoleGate loginNext={`/sos/${encodeURIComponent(id)}`}>{(user) => <SosLive id={id} staff={user.role !== "USER"} />}</RoleGate>;
}

/** For staff, and for the trusted contacts of the person. The API checks who may see it. */
export default function SosAlertPage({ params }: PageProps<"/sos/[id]">) {
  return (
    <div className="w-full space-y-3 px-2 py-4 sm:px-3 sm:py-6">
      <h1 className="page-title text-ink">Emergency SOS</h1>
      <Suspense fallback={<div aria-busy="true" aria-label="Loading" className="card h-96" />}>
        <Alert params={params} />
      </Suspense>
    </div>
  );
}