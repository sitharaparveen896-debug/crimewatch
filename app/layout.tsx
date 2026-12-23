import type { Metadata, Viewport } from "next";
// Self-hosted variable font (no network at build or run time).
import "@fontsource-variable/inter";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import { EmergencyStrip } from "@/components/layout/EmergencyStrip";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { BottomNav } from "@/components/layout/BottomNav";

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
  themeColor: "#ffffff",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only z-[2000] rounded-lg bg-surface px-4 py-2 font-semibold text-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <ToastProvider>
          <EmergencyStrip />
          <SiteHeader />
          <main id="main" className="w-full flex-1">
            {children}
          </main>
          <SiteFooter />
          <BottomNav />
        </ToastProvider>
      </body>
    </html>
  );
}
