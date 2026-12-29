import { after, NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getFeed, parseFeedFilters } from "@/lib/queries/feed";
import { checkSameOrigin, clientIp, jsonError } from "@/lib/http";
import { rateLimitAll, RATE_RULES } from "@/lib/rate-limit";
import { reportSchema } from "@/lib/validation-report";
import { saveReportImage, deleteReportImage, UploadError } from "@/lib/uploads";
import { generateTrackingCode } from "@/lib/ids";
import { analyzeReportSafely } from "@/lib/ai/analyze";
import { ANONYMOUS_ALIAS, MAX_UPLOAD_BYTES } from "@/lib/constants";
import { distanceKm, MAX_PIN_KM } from "@/lib/pin";
import { pushNewReport } from "@/lib/push";

/** Published feed with search and filters: ?q=&category=&area=&concern=&range=&sort=&page= */
export async function GET(req: NextRequest) {
  const filters = parseFeedFilters(Object.fromEntries(req.nextUrl.searchParams));
  const user = await getCurrentUser();
  const { posts, total, hasMore } = await getFeed(filters, user?.id ?? null);
  return NextResponse.json({ filters, total, hasMore, posts });
}

/**
 * Submit a report (FR-07 to FR-12). multipart/form-data, anonymous allowed.
 * Fields: title, description, category (slug), area (slug), observedAt?,
 * contact?, anonymous?, image? (JPG/PNG/WebP, max 5 MB).
 *
 * The report is stored as PENDING and is invisible publicly until an admin
 * publishes it (FR-10). AI triage runs after the response is sent (NFR-05).
 */
export async function POST(req: NextRequest) {
  const csrf = checkSameOrigin(req);
  if (csrf) return csrf;

  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_UPLOAD_BYTES + 256 * 1024) return jsonError(413, "The upload is too large. Images must be 5 MB or smaller.", { fieldErrors: { image: "Images must be 5 MB or smaller." } });

  const user = await getCurrentUser();
  const limited = await rateLimitAll([
    [`report:ip:${clientIp(req)}`, RATE_RULES.report],
    user ? [`report:user:${user.id}`, RATE_RULES.report] : ["report:anon:global", RATE_RULES.reportAnonGlobal],
  ]);
  if (limited) return limited;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError(400, "Send the report as multipart/form-data.");
  }
  const text = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : undefined;
  };

  const parsed = reportSchema.safeParse({
    title: text("title") ?? "",
    description: text("description") ?? "",
    category: text("category") ?? "",
    area: text("area") ?? "",
    pin: text("pin"),
    observedAt: text("observedAt"),
    contact: text("contact"),
    anonymous: text("anonymous"),
  });
  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "_")] ??= i.message;

  const [category, area] = parsed.success
    ? await Promise.all([
        db.category.findFirst({ where: { slug: parsed.data.category, isActive: true }, select: { id: true } }),
        db.area.findFirst({ where: { slug: parsed.data.area, isActive: true }, select: { id: true, latitude: true, longitude: true } }),
      ])
    : [null, null];
  if (parsed.success && !category) fieldErrors.category = "Choose a category from the list.";
  if (parsed.success && !area) fieldErrors.area = "Choose an area from the list.";

  const pin = parsed.success ? parsed.data.pin : null;
  if (pin && area && distanceKm({ lat: area.latitude, lng: area.longitude }, pin) > MAX_PIN_KM) fieldErrors.pin = "The pin is too far from the area you chose.";

  const image = form.get("image");
  const hasImage = image instanceof File && image.size > 0;
  if (Object.keys(fieldErrors).length || !parsed.success || !category || !area) {
    return jsonError(400, "Please check the highlighted fields.", { fieldErrors });
  }

  let imagePath: string | null = null;
  if (hasImage) {
    try {
      imagePath = await saveReportImage(image);
    } catch (err) {
      if (err instanceof UploadError) return jsonError(400, err.message, { fieldErrors: { image: err.message } });
      throw err;
    }
  }

  const linkToAccount = user !== null && !parsed.data.anonymous;
  let report: { id: string; trackingCode: string } | null = null;
  try {
    for (let attempt = 0; attempt < 5 && !report; attempt++) {
      try {
        report = await db.report.create({
          data: {
            title: parsed.data.title,
            description: parsed.data.description,
            imagePath,
            status: "PENDING",
            categoryId: category.id,
            areaId: area.id,
            authorId: linkToAccount ? user.id : null,
            alias: linkToAccount ? user.alias : ANONYMOUS_ALIAS,
            trackingCode: generateTrackingCode(),
            observedAt: parsed.data.observedAt ? new Date(parsed.data.observedAt) : null,
            optionalContact: parsed.data.contact ?? null,
            // Area centre, plus the optional pin rounded to about 100 m (NFR-12).
            approxLat: area.latitude,
            approxLng: area.longitude,
            pinLat: pin?.lat ?? null,
            pinLng: pin?.lng ?? null,
          },
          select: { id: true, trackingCode: true },
        });
      } catch (err) {
        // Tracking-code collision: try a new code.
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
      }
    }
    if (!report) throw new Error("Could not allocate a tracking code.");
  } catch (err) {
    if (imagePath) await deleteReportImage(imagePath);
    throw err;
  }

  await db.auditLog.create({
    data: {
      actorId: linkToAccount ? user.id : null,
      action: "REPORT_SUBMITTED",
      targetType: "REPORT",
      targetId: report.id,
      details: JSON.stringify({ anonymous: !linkToAccount, hasImage: Boolean(imagePath) }),
    },
  });

  const reportId = report.id;
  after(() => analyzeReportSafely(reportId));
  after(() => pushNewReport(reportId));

  return NextResponse.json(
    {
      trackingCode: report.trackingCode,
      status: "PENDING",
      linkedToAccount: linkToAccount,
      message: "Thank you. Your report is pending review and is not visible publicly until a moderator approves it.",
    },
    { status: 201 },
  );
}
