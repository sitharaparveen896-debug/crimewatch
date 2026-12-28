import Link from "next/link";
import { ArrowRight, BellRing, FileSearch, FileText, Lightbulb, Map as MapIcon, MapPinned, PlusCircle, ShieldCheck, User, type LucideIcon } from "lucide-react";
import type { ActiveAlert } from "@/lib/queries/alerts";
import type { AreasOverview } from "@/lib/queries/areas";
import { formatDate } from "@/lib/format";

const SEVERITY_LABEL: Record<string, string> = { CRITICAL: "Critical alert", WARNING: "Warning", INFO: "Advisory" };

/** Greeting for the current hour in Kochi, whatever the server's own time zone is. */
function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  return hour < 12 ? "Good morning," : hour < 17 ? "Good afternoon," : "Good evening,";
}

/** Home dashboard: greeting, the most important alert, key numbers and shortcuts. */
export function HomeOverview({ alias, overview }: { alias: string | null; overview: AreasOverview }) {
  const { alerts, areas, filters } = overview;
  const reports = areas.reduce((sum, a) => sum + a.count, 0);
  const elevated = areas.filter((a) => a.level === "HIGH" || a.level === "CRITICAL").length;

  return (
    <div className="mb-5 space-y-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-11 shrink-0 tone-fill place-items-center rounded-full text-base font-bold shadow-card">
          {alias ? alias.charAt(0) : <User className="size-5" />}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-xs text-muted">{greeting()}</p>
          <p className="truncate font-display text-xl font-semibold text-ink">{alias ?? "Neighbour"}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <HeroCard alert={alerts[0]} total={alerts.length} />

        <section aria-labelledby="overview-h" className="card p-3.5">
          <div className="mb-3 flex items-center justify-between px-0.5">
            <h2 id="overview-h" className="card-title text-ink">
              Safety overview
            </h2>
            <span className="text-xs font-medium text-brand">Last {filters.windowDays} days</span>
          </div>
          <ul className="grid grid-cols-3 gap-2.5">
            <Stat href={`/map?view=list&window=${filters.windowDays}`} tone="tone-blue" Icon={FileText} value={reports} label="Reviewed reports" />
            <Stat href="/alerts" tone="tone-orange" Icon={BellRing} value={alerts.length} label="Current alerts" />
            <Stat href="/map" tone="tone-pink" Icon={MapPinned} value={elevated} label="High-concern areas" />
          </ul>
        </section>
      </div>

      <nav aria-labelledby="quick-h" className="lg:hidden">
        <h2 id="quick-h" className="card-title mb-2.5 px-0.5 text-ink">
          Quick access
        </h2>
        <ul className="grid grid-cols-4 gap-2">
          <Quick href="/report" tone="tone-pink" Icon={PlusCircle} label="Report" />
          <Quick href="/map" tone="tone-blue" Icon={MapIcon} label="Safety map" />
          <Quick href="/track" tone="tone-violet" Icon={FileSearch} label="Track report" />
          <Quick href="/tips" tone="tone-cyan" Icon={Lightbulb} label="Safety tips" />
        </ul>
      </nav>
    </div>
  );
}

function HeroCard({ alert, total }: { alert: ActiveAlert | undefined; total: number }) {
  const Icon = alert ? BellRing : ShieldCheck;
  return (
    <Link href={alert ? "/alerts" : "/report"} className={`hero-card ${alert ? "tone-orange" : "tone-teal"} group relative flex min-h-44 flex-col overflow-hidden rounded-3xl p-4 text-white shadow-card`}>
      <ShieldCheck aria-hidden strokeWidth={1} className="absolute -right-4 -bottom-6 size-36 text-white/10" />
      <span className="flex items-center gap-2 text-xs font-medium text-white">
        <Icon aria-hidden className="size-4 shrink-0" />
        {alert ? `${SEVERITY_LABEL[alert.severity] ?? "Advisory"} · ${alert.area?.name ?? "City-wide"}` : "No active alerts"}
      </span>
      <span className="mt-2 line-clamp-3 max-w-[30rem] font-banner text-[2.5rem] leading-[0.98] tracking-wide text-balance">{alert ? alert.title : "Seen something concerning?"}</span>
      <span className="mt-auto flex items-end justify-between gap-3 pt-3">
        <span className="text-xs text-white">
          {alert ? `Until ${formatDate(alert.expiresAt)}${total > 1 ? ` · ${total - 1} more` : ""}` : "Share it anonymously"}
        </span>
        <span aria-hidden className="arrow-btn relative">
          <ArrowRight className="size-4" />
        </span>
      </span>
    </Link>
  );
}

function Stat({ href, Icon, value, label, tone }: { href: string; tone: string; Icon: LucideIcon; value: number; label: string }) {
  return (
    <li className="flex">
      <Link href={href} className={`tile ${tone} flex w-full min-w-0 flex-col gap-1.5 p-2.5 transition active:scale-95`}>
        <Icon aria-hidden className="tone-ink size-5" />
        <span className="font-display text-2xl leading-none font-extrabold tone-ink tabular-nums">{value}</span>
        <span className="text-xs leading-tight text-ink">{label}</span>
      </Link>
    </li>
  );
}

function Quick({ href, Icon, label, tone }: { href: string; tone: string; Icon: LucideIcon; label: string }) {
  return (
    <li>
      <Link href={href} className="flex flex-col items-center gap-1.5 text-center text-xs leading-tight font-semibold text-ink transition active:scale-95">
        <span className={`tone-fill ${tone} grid size-14 place-items-center rounded-2xl shadow-card`}>
          <Icon aria-hidden className="size-6" />
        </span>
        {label}
      </Link>
    </li>
  );
}
