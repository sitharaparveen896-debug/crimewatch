"use client";

import { AlertTriangle, ShieldCheck, Sparkles } from "lucide-react";
import type { SafetyTexts } from "@/lib/ai/safety";
import type { Threat } from "@/lib/queries/safety";
import { useLocale } from "@/lib/i18n/client";
import { CategoryIcon } from "@/components/feed/CategoryIcon";

/** Threats and precautions: Claude's text when there is one, else what the site knows about each kind of report. */
export function SafetyAdvice({ threats, general, ai }: { threats: Threat[]; general: string[]; ai: SafetyTexts | null }) {
  const locale = useLocale();
  const text = ai?.[locale];
  const tips = threats.length ? threats.map((t) => t.tip) : general;
  return (
    <div className="space-y-4">
      {text && (
        <div className="tile space-y-1 p-3">
          <p className="flex items-center gap-2 font-semibold text-ink">
            <Sparkles aria-hidden className="size-5 shrink-0 text-brand" /> AI analysis
          </p>
          <p data-i18n="raw" data-ai className="text-base text-ink">
            {text.summary}
          </p>
          <p className="text-sm text-muted">Written by AI from checked reports. It can contain mistakes.</p>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <h3 className="card-title flex items-center gap-2 text-ink">
            <AlertTriangle aria-hidden className="size-5 shrink-0 text-danger" /> Common threats
          </h3>
          {threats.length === 0 ? (
            <p className="text-base text-muted">No checked reports right now. That does not mean there is no risk.</p>
          ) : (
            <ul className="space-y-2">
              {threats.map((t) => (
                <li key={t.slug} className="flex items-center gap-2.5 text-base text-ink">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full text-white" style={{ backgroundColor: t.colour }}>
                    <CategoryIcon icon={t.icon} className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="block font-semibold">{t.name}</span>
                    <span className="block text-muted">{`${t.count} report${t.count === 1 ? "" : "s"}`}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {text && (
            <ul data-i18n="raw" className="list-disc space-y-1 pl-5 text-base text-muted marker:text-danger">
              {text.threats.map((s) => (
                <li key={s} data-i18n="raw">
                  {s}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0 space-y-2">
          <h3 className="card-title flex items-center gap-2 text-ink">
            <ShieldCheck aria-hidden className="size-5 shrink-0 text-brand" /> Recommended precautions
          </h3>
          <ul className="list-disc space-y-1.5 pl-5 text-base text-muted marker:text-brand">
            {text
              ? text.precautions.map((s) => (
                  <li key={s} data-i18n="raw">
                    {s}
                  </li>
                ))
              : tips.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}
