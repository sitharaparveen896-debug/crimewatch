import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
// Self-hosted fonts (no network at build or run time).
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource/bebas-neue/latin.css";
import "./globals.css";
import { MotionProvider } from "@/components/ui/MotionProvider";
import { Preloader } from "@/components/ui/Preloader";
import { ToastProvider } from "@/components/ui/Toast";
import { EmergencyStrip } from "@/components/layout/EmergencyStrip";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LiveTicker, LiveTickerSkeleton } from "@/components/layout/LiveTicker";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { BottomNav } from "@/components/layout/BottomNav";
import { Assistant } from "@/components/assistant/Assistant";
import { SosButton } from "@/components/sos/SosButton";
import { StaffWatch } from "@/components/sos/StaffWatch";
import { WalkKeeper } from "@/components/walk/WalkKeeper";
import { NearbyWatcher } from "@/components/nearby/NearbyWatcher";
import { LanguageBoot, LanguageEffects } from "@/components/layout/LanguageSwitcher";

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3000"),
  title: {
    default: "CrimeWatch Kochi — community safety awareness",
    template: "%s · CrimeWatch Kochi",
  },
  description:
    "Anonymous, moderated community safety awareness for Kochi: reviewed reports, a colour-coded area safety map, alerts and safety tips.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#a81522",
  colorScheme: "light",
};

export default function RootLayout({ children, modal }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <LanguageBoot />
        <Preloader />
        <a
          href="#main"
          className="sr-only z-[2000] rounded-lg bg-surface px-4 py-2 font-semibold text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <MotionProvider>
          <ToastProvider>
          <EmergencyStrip />
          <SiteHeader />
          <Suspense fallback={<LiveTickerSkeleton />}>
            <LiveTicker />
          </Suspense>
          <main id="main" className="w-full flex-1">
            {children}
          </main>
          {modal}
          <SiteFooter />
          <BottomNav />
          <Assistant />
          <SosButton />
          <Suspense fallback={null}>
            <StaffWatch />
          </Suspense>
          <WalkKeeper />
          <NearbyWatcher />
          <Suspense fallback={null}>
            <LanguageEffects />
          </Suspense>
          </ToastProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
