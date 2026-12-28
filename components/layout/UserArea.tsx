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
      <Link href="/login" className="flex min-h-11 items-center rounded-xl px-1 text-sm min-[360px]:px-2 font-semibold whitespace-nowrap text-ink hover:bg-tint sm:px-3">
        Log in
      </Link>
      <Link
        href="/register"
        className="btn btn-secondary hidden px-3 sm:inline-flex"
      >
        Join
      </Link>
    </div>
  );
}

export function UserAreaSkeleton() {
  return <div aria-hidden className="h-9 w-24 animate-pulse rounded-xl bg-tint" />;
}
