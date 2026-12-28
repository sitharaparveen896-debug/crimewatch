import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-10 bg-brand-strong pb-28 lg:pb-0">
      <div className="mx-auto max-w-[96rem] space-y-4 px-2 py-8 text-sm text-[#dff3ef]">
        <p className="font-display text-lg font-semibold text-white">
          For emergencies call <a href="tel:112" className="font-bold underline">112</a>. This platform is not a substitute
          for reporting to police.
        </p>
        <p>
          Content reflects reviewed community reports and awareness information, not official crime statistics or findings.
          Reports are moderated before publication and never name individuals.
        </p>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {[
              ["/about", "About"],
              ["/privacy", "Privacy"],
              ["/terms", "Terms"],
              ["/alerts", "Alerts"],
              ["/tips", "Safety tips"],
              ["/track", "Track a report"],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="inline-flex min-h-11 items-center underline-offset-2 font-semibold text-white hover:underline">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-xs text-[#bfe3dc]">
          © CrimeWatch Kochi · map by OpenFreeMap, data © OpenStreetMap contributors
        </p>
      </div>
    </footer>
  );
}
