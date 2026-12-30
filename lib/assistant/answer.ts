import "server-only";
import { db } from "@/lib/db";
import { getConcernThresholds } from "@/lib/concern";
import { PUBLIC_STATUSES } from "@/lib/constants";
import { translationsOf } from "@/lib/i18n/server";
import { getAreasOverview, parseMapFilters, type AreasOverview, type AreaSummary } from "@/lib/queries/areas";
import { findTopic, OTHER, questionOf, type Topic } from "@/lib/assistant/topics";
import type { AreaFacts, AssistantReply } from "@/lib/assistant/types";

/* Reviewed, public information only: the same numbers, alerts and tips as the map. */

export interface Situation {
  topic: Topic;
  facts: AreaFacts | null;
  /** Safety advice for what was reported in the area. */
  areaTips: string[];
  cityAlerts: string[];
  /** The question itself names the area. */
  named: boolean;
}

/** Endings change in Malayalam, Tamil and Hindi, so the last sign of a name is left out. */
const stem = (s: string) => s.toLowerCase().replace(/(?:\u0d4d|\u0d7c|\u0d7d|\u0d7e|\u0d7b|\u0d7a|\u0d02|\u0bcd|\u0bae\u0bcd|\u0901|\u0902|\u093e)$/u, "");

function findArea(question: string, areas: AreaSummary[]): { area: AreaSummary; rest: string } | null {
  const q = question.toLowerCase().replace(/\s+/g, " ");
  // The longest name first: "Ernakulam South" before "Ernakulam".
  for (const area of [...areas].sort((a, b) => b.name.length - a.name.length)) {
    const english = new RegExp(`\\b${area.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*")}\\b`, "i");
    if (english.test(q)) return { area, rest: q.replace(english, " ") };
  }
  for (const area of areas) {
    for (const name of localNames(area.name)) {
      if (name.length >= 3 && q.includes(name)) return { area, rest: q.replace(name, " ") };
    }
  }
  return null;
}

const names = new Map<string, string[]>();
function localNames(name: string): string[] {
  let list = names.get(name);
  if (!list) names.set(name, (list = translationsOf(name, "\n").split("\n").map(stem)));
  return list;
}

async function hasDemo(areaId: string, windowDays: number): Promise<boolean> {
  const since = new Date(Date.now() - windowDays * 86_400_000);
  return (await db.report.count({ where: { areaId, status: { in: PUBLIC_STATUSES }, deletedAt: null, isDemo: true, publishedAt: { gte: since } } })) > 0;
}

function tipsFor(area: AreaSummary, overview: AreasOverview): string[] {
  return area.topCategories.flatMap((c) => overview.categories.find((x) => x.slug === c.slug)?.safetyTip ?? []);
}

/** Works out what the question is about and what is known about the area. */
export async function understand(question: string, areaSlug: string): Promise<Situation> {
  const { windowDays } = await getConcernThresholds();
  const overview = await getAreasOverview(parseMapFilters({}, windowDays));
  const found = findArea(question, overview.areas);
  const area = found?.area ?? overview.areas.find((a) => a.slug === areaSlug) ?? null;
  const topic = findTopic(found?.rest ?? question) ?? (found ? findTopic("area")! : OTHER);
  const facts: AreaFacts | null = area && {
    slug: area.slug,
    name: area.name,
    level: area.level,
    count: area.count,
    windowDays: overview.filters.windowDays,
    demo: area.count > 0 && (await hasDemo(area.id, overview.filters.windowDays)),
    categories: area.categoryCounts.map(({ slug, name, count }) => ({ slug, name, count })),
    alerts: overview.alerts.filter((a) => area.alertIds.includes(a.id)).map((a) => a.title),
  };
  return {
    topic,
    facts,
    areaTips: area ? tipsFor(area, overview) : [],
    cityAlerts: overview.alerts.filter((a) => overview.cityWideAlertIds.includes(a.id)).map((a) => a.title),
    named: Boolean(found),
  };
}

const plural = (n: number) => `${n} reviewed report${n === 1 ? "" : "s"}`;

/** The prepared answer, in English; the page translates it. */
export function localReply({ topic, facts, areaTips, cityAlerts, named }: Situation): AssistantReply {
  const aboutArea = topic.id === "area";
  const reply: AssistantReply = {
    source: "LOCAL",
    urgent: Boolean(topic.urgent),
    intro: topic.intro,
    area: facts && !topic.urgent && (aboutArea || named) ? facts : null,
    namedArea: named && facts ? facts.slug : null,
    risks: [],
    steps: [...topic.steps],
    avoid: topic.avoid ?? [],
    calls: topic.calls ?? [],
    links: topic.links ?? [],
    followups: topic.next.flatMap((id) => questionOf(id) ?? []),
    askArea: false,
  };
  if (topic.urgent) return reply; // nothing in the way of the number to call

  if (aboutArea) {
    if (!facts) {
      return { ...reply, askArea: true, intro: "Choose an area, or use your location, and I will tell you what was reported there.", risks: cityAlerts.slice(0, 2).map((a) => `Safety alert: ${a}`), calls: [] };
    }
    reply.intro = facts.count ? `This is what people reported in ${facts.name}.` : `There are no reviewed reports from ${facts.name} in the last ${facts.windowDays} days. That does not mean there is no risk.`;
    reply.risks = facts.categories.slice(0, 3).map((c) => `${c.name}: ${plural(c.count)}`);
    reply.steps = areaTips.length ? areaTips : OTHER.steps;
  } else if (facts) {
    const same = facts.categories.find((c) => c.slug === topic.category);
    if (same) reply.risks = [`${same.name}: ${plural(same.count)} in ${facts.name}`];
  }
  // The card already lists the alerts of its area.
  if (facts && !reply.area) reply.risks.push(...facts.alerts.slice(0, 2).map((a) => `Safety alert: ${a}`));
  if (aboutArea) reply.risks.push(...cityAlerts.slice(0, 2).map((a) => `Safety alert: ${a}`));
  return reply;
}
