import { Suspense } from "react";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { DesktopNav } from "@/components/layout/DesktopNav";
import { HeaderSearch } from "@/components/layout/HeaderSearch";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { UserArea, UserAreaSkeleton } from "@/components/layout/UserArea";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-[1000] border-b border-edge/70 bg-surface/90 backdrop-blur-md">
      <div className="relative mx-auto flex h-14 lg:h-16 max-w-7xl items-center gap-1 px-2 sm:gap-3 sm:px-4">
        <Logo />
        <DesktopNav />
        <div className="ml-auto flex items-center gap-1 md:flex-1 md:justify-end md:gap-2">
          <HeaderSearch />
          <Link href="/report" className="btn btn-primary hidden px-3 sm:inline-flex">
            <PlusCircle aria-hidden className="size-4" /> Report<span className="sr-only"> a concern</span>
          </Link>
          <Suspense fallback={<span aria-hidden className="size-11" />}>
            <NotificationBell />
          </Suspense>
          <Suspense fallback={<UserAreaSkeleton />}>
            <UserArea />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
