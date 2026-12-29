import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getPictureUrl } from "@/lib/profile-picture";
import { UserMenu } from "@/components/layout/UserMenu";

/** Reads the session, so it is rendered inside a <Suspense> boundary. */
export async function UserArea() {
  const user = await getCurrentUser();
  if (user) return <UserMenu alias={user.alias} role={user.role} picture={await getPictureUrl(user.id)} />;
  return (
    <div className="flex items-center gap-1">
      {/* Below 375px there is no room; the Profile tab at the bottom leads to the login page. */}
      <Link href="/login" className="site-login hidden min-h-11 items-center rounded-xl px-2 text-sm font-semibold min-[375px]:flex whitespace-nowrap text-ink hover:bg-tint sm:px-3">
        Log in
      </Link>
      <Link
        href="/register"
        className="site-join btn btn-secondary hidden px-3 sm:inline-flex"
      >
        Join
      </Link>
    </div>
  );
}

export function UserAreaSkeleton() {
  return <div aria-hidden className="h-9 w-24 animate-pulse rounded-xl bg-tint" />;
}
