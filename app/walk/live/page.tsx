import type { Metadata } from "next";
import { LiveView } from "@/components/walk/screens";

export const metadata: Metadata = {
  title: "Live walk",
  description: "Follow the walk of someone who shared it with you.",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function LiveWalkPage() {
  return (
    <div className="w-full space-y-3 px-2 py-4 sm:px-3 sm:py-6">
      <h1 className="page-title text-ink">Live walk</h1>
      <LiveView />
    </div>
  );
}
