import "server-only";
import { db } from "@/lib/db";
import {
  DUPLICATE_WINDOW_DAYS,
  findDuplicates,
  localAnalyzeReport,
  localModerate,
  maxRisk,
  mergeFlags,
  type AnalysisInput,
  type ReportAnalysis,
} from "@/lib/ai/local";
import { claudeAnalyzeReport, claudeConfigured } from "@/lib/ai/claude";

/**
 * Runs triage for one report and stores it as a new AiAnalysis row (history is
 * kept; the newest row is the current one). Called after the submit response
 * has been sent (NFR-05), so it never delays the citizen.
 *
 * Advisory only (FR-40): this never changes the report's status, never
 * publishes or rejects, and never contacts the submitter.
 */
export async function analyzeReport(reportId: string): Promise<ReportAnalysis | null> {
  const report = await db.report.findUnique({
    where: { id: reportId },
    select: { id: true, title: true, description: true, areaId: true, categoryId: true, createdAt: true, area: { select: { name: true } } },
  });
  if (!report) return null;

  const categories = await db.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { slug: true, name: true } });
  // Only the text needed for analysis. optionalContact, author and IP are never read here.
  const input: AnalysisInput = { title: report.title, description: report.description, areaName: report.area.name, categories };

  let analysis: ReportAnalysis;
  let fallbackReason: string | null = null;
  if (claudeConfigured()) {
    try {
      analysis = await claudeAnalyzeReport(input);
      // Belt and braces: the deterministic regex checks always run too, so a
      // phone number or named person is flagged even if the model misses it.
      const local = localModerate(`${report.title}\n${report.description}`);
      analysis = { ...analysis, flags: mergeFlags(analysis.flags, local.flags), riskLevel: maxRisk(analysis.riskLevel, local.riskLevel) };
    } catch (err) {
      fallbackReason = err instanceof Error ? err.message : "Claude request failed.";
      console.warn(`[ai] Claude analysis failed for report ${reportId}; using local analysis. ${fallbackReason}`);
      analysis = localAnalyzeReport(input);
    }
  } else {
    analysis = localAnalyzeReport(input);
  }

  const since = new Date(report.createdAt.getTime() - DUPLICATE_WINDOW_DAYS * 86_400_000);
  const candidates = await db.report.findMany({
    where: {
      id: { not: report.id },
      areaId: report.areaId,
      categoryId: report.categoryId,
      deletedAt: null,
      status: { not: "REJECTED" },
      createdAt: { gte: since },
    },
    select: { id: true, title: true, description: true, status: true },
    take: 200,
  });
  const duplicates = findDuplicates(report, candidates);

  await db.$transaction([
    db.aiAnalysis.create({
      data: {
        reportId: report.id,
        source: analysis.source,
        model: analysis.model,
        suggestedCategorySlug: analysis.suggestedCategorySlug,
        confidence: analysis.confidence,
        summary: analysis.summary,
        riskLevel: analysis.riskLevel,
        riskFlags: JSON.stringify(analysis.flags),
        duplicates: JSON.stringify(duplicates),
        fallbackReason,
      },
    }),
    db.report.update({ where: { id: report.id }, data: { aiRiskLevel: analysis.riskLevel } }),
  ]);
  return analysis;
}

/** For after(): never throws. */
export async function analyzeReportSafely(reportId: string): Promise<void> {
  try {
    await analyzeReport(reportId);
  } catch (err) {
    console.error(`[ai] analysis failed for report ${reportId}`, err);
  }
}
