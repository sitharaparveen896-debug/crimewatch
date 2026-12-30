"use client";

import dynamic from "next/dynamic";

// Both need the phone's storage and clock, so they are only drawn in the browser.
const loading = () => <div aria-busy="true" aria-label="Loading" className="card h-96" />;
export const WalkScreen = dynamic(() => import("@/components/walk/WalkScreen"), { ssr: false, loading });
export const LiveView = dynamic(() => import("@/components/walk/LiveView"), { ssr: false, loading });
