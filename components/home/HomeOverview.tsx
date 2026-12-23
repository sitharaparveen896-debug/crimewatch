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
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-base font-semibold text-brand shadow-card">
          {alias ? alias.charAt(0) : <User className="size-5" />}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-xs text-muted">{greeting()}</p>
          <p className="truncate text-xl font-semibold text-ink">{alias ?? "Neighbour"}</p>
        </div>
        <Link href="/alerts" aria-label={`Alerts: ${alerts.length} active`} className="relative grid size-11 shrink-0 place-items-center rounded-full bg-surface text-ink shadow-card">
          <BellRing aria-hidden className="size-[18px]" />
          {alerts.length > 0 && <span aria-hidden className="absolute top-0.5 right-0.5 size-2.5 rounded-full bg-danger ring-2 ring-white" />}
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <HeroCard alert={alerts[0]} total={alerts.length} />

        <section aria-labelledby="overview-h" className="card p-3.5">
          <div className="mb-3 flex items-center justify-between px-0.5">
            <h2 id="overview-h" className="text-sm font-semibold text-ink">
              Safety overview
            </h2>
            <span className="text-xs font-medium text-brand">Last {filters.windowDays} days</span>
          </div>
          <ul className="grid grid-cols-3 gap-2.5">
            <Stat href={`/map?view=list&window=${filters.windowDays}`} Icon={FileText} value={reports} label="Reviewed reports" />
            <Stat href="/alerts" Icon={BellRing} value={alerts.length} label="Current alerts" />
            <Stat href="/map" Icon={MapPinned} value={elevated} label="High-concern areas" />
          </ul>
        </section>
      </div>

      <nav aria-labelledby="quick-h" className="lg:hidden">
        <h2 id="quick-h" className="mb-2.5 px-0.5 text-sm font-semibold text-ink">
          Quick access
        </h2>
        <ul className="grid grid-cols-4 gap-2">
          <Quick href="/report" Icon={PlusCircle} label="Report" />
          <Quick href="/map" Icon={MapIcon} label="Safety map" />
          <Quick href="/track" Icon={FileSearch} label="Track report" />
          <Quick href="/tips" Icon={Lightbulb} label="Safety tips" />
        </ul>
      </nav>
    </div>
  );
}

function HeroCard({ alert, total }: { alert: ActiveAlert | undefined; total: number }) {
  const Icon = alert ? BellRing : ShieldCheck;
  return (
    <Link href={alert ? "/alerts" : "/report"} className="hero-card group relative flex min-h-36 flex-col overflow-hidden rounded-3xl p-4 text-white shadow-card">
      <ShieldCheck aria-hidden strokeWidth={1} className="absolute -right-4 -bottom-6 size-36 text-white/10" />
      <span className="flex items-center gap-2 text-xs font-medium text-white/90">
        <Icon aria-hidden className="size-4 shrink-0" />
        {alert ? `${SEVERITY_LABEL[alert.severity] ?? "Advisory"} · ${alert.area?.name ?? "City-wide"}` : "No active alerts"}
      </span>
      <span className="mt-2 line-clamp-2 max-w-[18rem] text-lg leading-snug font-semibold">{alert ? alert.title : "Seen something concerning?"}</span>
      <span className="mt-auto flex items-end justify-between gap-3 pt-3">
        <span className="text-xs text-white/85">
          {alert ? `Until ${formatDate(alert.expiresAt)}${total > 1 ? ` · ${total - 1} more` : ""}` : "Share it anonymously"}
        </span>
        <span aria-hidden className="arrow-btn relative">
          <ArrowRight className="size-4" />
        </span>
      </span>
    </Link>
  );
}

function Stat({ href, Icon, value, label }: { href: string; Icon: LucideIcon; value: number; label: string }) {
  return (
    <li className="flex">
      <Link href={href} className="tile flex w-full flex-col gap-1.5 p-3">
        <Icon aria-hidden className="size-[18px] text-brand" />
        <span className="text-lg leading-none font-bold text-ink tabular-nums">{value}</span>
        <span className="text-[11px] leading-tight text-muted">{label}</span>
      </Link>
    </li>
  );
}

function Quick({ href, Icon, label }: { href: string; Icon: LucideIcon; label: string }) {
  return (
    <li>
      <Link href={href} className="flex flex-col items-center gap-1.5 text-center text-[11px] leading-tight font-medium text-ink">
        <span className="tile grid size-14 place-items-center text-brand">
          <Icon aria-hidden className="size-5" />
        </span>
        {label}
      </Link>
    </li>
  );
}
