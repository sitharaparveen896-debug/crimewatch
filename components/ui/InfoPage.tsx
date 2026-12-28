import type { ReactNode } from "react";
import Link from "next/link";

/** Shared layout for the policy and project pages (/about, /privacy, /terms). */
export function InfoPage({ title, intro, updated, children }: { title: string; intro: ReactNode; updated?: string; children: ReactNode }) {
  return (
    <div className="w-full px-2 py-6 sm:px-3 sm:py-10">
      <header className="hero-card space-y-2 rounded-3xl p-4 text-white shadow-card sm:p-6">
        <h1 className="page-title pr-10">{title}</h1>
        <div className="max-w-6xl text-lg">{intro}</div>
        {updated && <p className="text-xs">Last updated {updated}</p>}
      </header>
      <div className="info-prose mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">{children}</div>
      <nav aria-label="Policy pages" className="mt-10 border-t border-edge pt-4">
        <ul className="flex flex-wrap gap-x-4 text-sm">
          {[
            ["/about", "About"],
            ["/privacy", "Privacy notice"],
            ["/terms", "Terms of use"],
          ].map(([href, label]) => (
            <li key={href}>
              <Link href={href} className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline">
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export function InfoSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card h-full space-y-3 p-4 sm:p-6">
      <h2 id={id} className="section-title text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Contact line for data requests; set CONTACT_EMAIL in .env.local for a deployment. */
export function contactLine() {
  const email = process.env.CONTACT_EMAIL;
  return email ? (
    <>
      email{" "}
      <a href={`mailto:${email}`} className="font-semibold text-brand underline">
        {email}
      </a>
    </>
  ) : (
    <>contact the administrators of this deployment</>
  );
}
