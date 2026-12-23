import type { Metadata } from "next";
import { ForbiddenNotice } from "@/components/auth/ForbiddenNotice";

export const metadata: Metadata = { title: "Access denied", robots: { index: false } };

/** proxy.ts rewrites unauthorised page requests here with HTTP status 403. */
export default function ForbiddenPage() {
  return <ForbiddenNotice />;
}
