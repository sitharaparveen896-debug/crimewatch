import type { ReactNode } from "react";
import Link from "next/link";

/** Shared layout for the policy and project pages (/about, /privacy, /terms). */
export function InfoPage({ title, intro, updated, children }: { title: string; intro: ReactNode; updated?: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-3 py-6 sm:px-4 sm:py-10">
      <header className="space-y-2 border-b border-edge pb-5">
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
        <div className="text-muted">{intro}</div>
        {updated && <p className="text-xs text-faint">Last updated {updated}</p>}
      </header>
      <div className="info-prose mt-6 space-y-8">{children}</div>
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
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-xl font-bold text-ink">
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
