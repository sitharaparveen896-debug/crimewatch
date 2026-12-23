import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BellRing } from "lucide-react";
import { io } from "next/cache";
import { getReferral } from "@/lib/queries/police";
import { formatDate } from "@/lib/format";
import { CategoryChip } from "@/components/feed/CategoryChip";
import { PoliceNoteForm } from "@/components/police/PoliceNoteForm";
import { AreaMiniMap } from "@/components/map/AreaMiniMap";

export const metadata: Metadata = { title: "Referred report" };

export default async function PoliceReferralPage({ params }: PageProps<"/police/[id]">) {
  const { id } = await params;
  await io();
  const r = await getReferral(id);
  if (!r) notFound();
  const rep = r.report;

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-6 sm:px-4">
      <Link href="/police" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Referred reports
      </Link>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <article aria-labelledby="ref-title" className="card min-w-0 space-y-4 overflow-hidden">
          {rep.imagePath && (
            <div className="relative aspect-[16/9] bg-tint">
              <Image src={rep.imagePath} alt="Image attached to the reviewed report" fill sizes="(min-width: 1024px) 700px, 100vw" className="object-contain" />
            </div>
          )}
          <div className="space-y-4 p-4 sm:p-6">
            <CategoryChip name={rep.category.name} colour={rep.category.colour} icon={rep.category.icon} />
            <h1 id="ref-title" className="text-2xl font-bold text-ink">
              {rep.title}
            </h1>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-faint">Area</dt>
                <dd className="text-ink">{rep.area.name}</dd>
              </div>
              <div>
                <dt className="text-faint">Observed</dt>
                <dd className="text-ink">{rep.observedAt ? formatDate(rep.observedAt, true) : "Not given"}</dd>
              </div>
              <div>
                <dt className="text-faint">Submitted · published</dt>
                <dd className="text-ink">
                  {formatDate(rep.createdAt)} · {rep.publishedAt ? formatDate(rep.publishedAt) : "not public"}
                </dd>
              </div>
            </dl>
            {rep.publishedSummary && (
              <div className="rounded-xl bg-tint p-3 ring-1 ring-edge">
                <p className="text-xs font-semibold text-brand">Moderator-approved summary</p>
                <p className="text-ink">{rep.publishedSummary}</p>
              </div>
            )}
            <p className="whitespace-pre-line text-muted">{rep.description}</p>
            {rep.pinLat !== null && rep.pinLng !== null && (
              <div className="h-56 overflow-hidden rounded-xl ring-1 ring-edge">
                <AreaMiniMap lat={rep.area.latitude} lng={rep.area.longitude} radius={rep.area.radiusMeters} label={rep.area.name} pin={{ lat: rep.pinLat, lng: rep.pinLng }} />
              </div>
            )}
            <p className="rounded-xl bg-surface px-3 py-2 text-xs text-faint ring-1 ring-edge">
              Reviewed community report, edited by a moderator to remove identifying details. Unverified; not evidence. The reporter&apos;s identity is withheld by design.
            </p>
          </div>
        </article>

        <aside aria-label="Referral" className="min-w-0 space-y-4">
          <section aria-labelledby="mod-note" className="card space-y-2 p-4">
            <h2 id="mod-note" className="font-bold text-ink">
              Moderator&apos;s referral note
            </h2>
            <p className="text-sm text-muted">{r.note}</p>
            <p className="text-xs text-faint">
              Referred {formatDate(r.referredAt, true)} · updated {formatDate(r.updatedAt, true)}
            </p>
          </section>
          <section aria-labelledby="pol-h" className="card space-y-3 p-4">
            <h2 id="pol-h" className="font-bold text-ink">
              Police status
            </h2>
            <PoliceNoteForm id={r.id} status={r.policeStatus} note={r.policeNote} />
          </section>
          {r.areaAlerts.length > 0 && (
            <section aria-labelledby="pa-h" className="card space-y-2 p-4">
              <h2 id="pa-h" className="flex items-center gap-2 font-bold text-ink">
                <BellRing aria-hidden className="size-4 text-brand" /> Active alerts in {rep.area.name}
              </h2>
              <ul className="space-y-1 text-sm text-muted">
                {r.areaAlerts.map((a) => (
                  <li key={a.id}>{a.title}</li>
                ))}
              </ul>
            </section>
          )}
          <Link href={`/areas/${rep.area.slug}`} className="btn btn-secondary w-full">
            {rep.area.name} area insights
          </Link>
        </aside>
      </div>
    </div>
  );
}
