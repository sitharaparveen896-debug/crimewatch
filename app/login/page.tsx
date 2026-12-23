import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard, FormSkeleton } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  // Demo credentials are seeded local accounts; shown only with SHOW_DEMO_ACCOUNTS=true.
  const showDemo = process.env.SHOW_DEMO_ACCOUNTS === "true";
  return (
    <AuthCard title="Log in" subtitle="Log in to comment, react and track your reports. You always appear under your anonymous alias.">
      <Suspense fallback={<FormSkeleton />}>
        <LoginForm showDemo={showDemo} />
      </Suspense>
    </AuthCard>
  );
}
