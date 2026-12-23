import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, type SessionUser } from "@/lib/auth";
import type { Role } from "@/lib/constants";
import { ForbiddenNotice } from "@/components/auth/ForbiddenNotice";

/**
 * Server-side role check for page trees (second line of defence after
 * proxy.ts). Must be rendered inside <Suspense> because it reads cookies.
 */
export async function RoleGate({
  roles,
  loginNext,
  children,
}: {
  roles?: Role[];
  loginNext: string;
  children: ReactNode | ((user: SessionUser) => ReactNode);
}) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(loginNext)}`);
  if (roles && !roles.includes(user.role)) return <ForbiddenNotice />;
  return <>{typeof children === "function" ? children(user) : children}</>;
}
