import type { Metadata } from "next";
import Link from "next/link";
import { EMERGENCY_NUMBERS } from "@/lib/constants";
import { InfoPage, InfoSection } from "@/components/ui/InfoPage";

export const metadata: Metadata = {
  title: "About",
  description: "What CrimeWatch Kochi is, how reports are moderated, and what the safety map does and does not show.",
};

export default function AboutPage() {
  return (
    <InfoPage
      title="About CrimeWatch Kochi"
      intro={
        <p>
          A community safety-awareness platform for Kochi. Residents share concerns about suspected drug trafficking, human trafficking, harassment, cybercrime, theft and
          other public-safety issues. Moderators review every report before anything is published.
        </p>
      }
    >
      <InfoSection id="what" title="What this platform is, and is not">
        <ul>
          <li>
            <strong>It is</strong> a place to raise awareness of patterns of concern in neighbourhoods, share practical safety tips and read moderator-reviewed community posts.
          </li>
          <li>
            <strong>It is not</strong> an emergency service, a police complaint system or a source of official crime statistics. Nothing here is a finding of guilt.
          </li>
          <li>
            <strong>It never names individuals.</strong> Posts describe concerns in general terms. Names, phone numbers, addresses and vehicle numbers are removed before
            publication.
          </li>
        </ul>
      </InfoSection>

      <InfoSection id="how" title="How a report becomes a post">
        <ol className="list-decimal space-y-1.5 pl-5 marker:font-semibold marker:text-brand">
          <li>Anyone can submit a report, with or without an account. You get a tracking code to follow its progress.</li>
          <li>An automatic check (Claude AI if configured, otherwise local rules on our server) suggests a category and a summary and flags personal details or risky wording.</li>
          <li>
            A human moderator decides. They may edit the report for safety and publish it, ask you for changes, reject it with a reason or refer it to police liaison. The AI never
            publishes, rejects or contacts anyone by itself.
          </li>
          <li>Published posts appear under an alias, such as &ldquo;Anonymous citizen&rdquo;. Readers can comment and flag content for review.</li>
        </ol>
      </InfoSection>

      <InfoSection id="map" title="About the safety map">
        <p>
          Each area is shaded <strong>Low, Moderate, High or Critical</strong> from the number of moderator-reviewed reports in a recent period, weighted by type of concern. Pins
          are approximate spots that reporters chose to add, rounded to about 100 metres and shown only after a moderator publishes the report. We never record where a reporter is. Unreviewed reports never change an area&apos;s level.
        </p>
        <p>
          <Link href="/map" className="font-semibold text-brand underline">
            Open the safety map
          </Link>{" "}
          or read the{" "}
          <Link href="/tips" className="font-semibold text-brand underline">
            safety tips
          </Link>
          .
        </p>
      </InfoSection>

      <InfoSection id="score" title="About the safety score">
        <p>
          Each area gets a score from 0 to 100 from the reports that moderators checked in the last 90 days. It is a fixed calculation that anyone can follow, not an official rating. A high score does not mean there is no risk.
        </p>
        <p>
          <Link href="/safety" className="font-semibold text-brand underline">
            See all safety scores
          </Link>
        </p>
      </InfoSection>

      <InfoSection id="police" title="Police referrals">
        <p>
          Moderators may refer a reviewed post to authorised police personnel for awareness. Police viewers see the moderator-edited report only. They never see who submitted it
          or any contact details. A referral is not a police complaint. If you need to report a crime, contact the police directly.
        </p>
      </InfoSection>

      <InfoSection id="emergency" title="Emergency numbers">
        <ul>
          {EMERGENCY_NUMBERS.map((e) => (
            <li key={e.number}>
              {e.label}:{" "}
              <a href={`tel:${e.number}`} className="font-bold text-danger-ink underline">
                {e.number}
              </a>
            </li>
          ))}
        </ul>
        <p className="text-sm">Numbers are those published for Kerala at the time of writing. Verify them locally.</p>
      </InfoSection>
    </InfoPage>
  );
}
