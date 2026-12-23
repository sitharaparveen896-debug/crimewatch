import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage, InfoSection } from "@/components/ui/InfoPage";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "Rules for posting on CrimeWatch Kochi: awareness, not accusation; no personal details; moderation and limits of the service.",
};

export default function TermsPage() {
  return (
    <InfoPage
      title="Terms of use"
      updated="22 December 2026"
      intro={<p>By using CrimeWatch Kochi you agree to these rules. They exist to keep people safe, including the people being written about.</p>}
    >
      <InfoSection id="rules" title="What you may post">
        <ul>
          <li>Share concerns you have seen or experienced, in good faith, as awareness for your neighbourhood.</li>
          <li>
            <strong>Do not name or identify anyone.</strong> No names, photos of faces, phone numbers, addresses, house numbers or vehicle numbers.
          </li>
          <li>
            <strong>Describe, don&apos;t accuse.</strong> Write &ldquo;a concern was noticed&rdquo; rather than stating that someone is guilty. Do not call for anyone to be
            harassed, boycotted or harmed.
          </li>
          <li>No abuse, hate speech, threats, spam, advertising or knowingly false reports.</li>
          <li>Upload only images you took or have the right to share. Never upload images that identify victims or children.</li>
        </ul>
      </InfoSection>

      <InfoSection id="moderation" title="Moderation">
        <p>
          Every report is reviewed before publication. Moderators may edit reports to remove identifying details, ask you for changes, decline to publish, unpublish, hide comments,
          refer reviewed posts to police liaison and disable accounts that break these rules. Automated analysis helps moderators but never decides. If your report is rejected,
          you will see the reason on the{" "}
          <Link href="/track" className="font-semibold text-brand underline">
            tracking page
          </Link>
          .
        </p>
      </InfoSection>

      <InfoSection id="limits" title="Limits of the service">
        <ul>
          <li>
            <strong>This is not an emergency service.</strong> It is not monitored around the clock. Call 112 if anyone is in danger.
          </li>
          <li>Submitting a report here is not a police complaint. Referrals to police are for awareness, and no follow-up is promised.</li>
          <li>
            Posts, concern levels and area insights reflect reviewed community reports. They are not verified facts or official crime data, and nothing here is evidence or a finding
            of guilt.
          </li>
          <li>The service is provided as is. It may be unavailable or changed at any time.</li>
        </ul>
      </InfoSection>

      <InfoSection id="your-content" title="Your content">
        <p>
          You keep the rights to what you write. By submitting it, you allow us to publish the moderator-edited version on this platform. Your privacy is covered in the{" "}
          <Link href="/privacy" className="font-semibold text-brand underline">
            privacy notice
          </Link>
          .
        </p>
      </InfoSection>
    </InfoPage>
  );
}
