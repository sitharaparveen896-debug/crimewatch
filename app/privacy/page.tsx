import type { Metadata } from "next";
import { SESSION_TTL_DAYS } from "@/lib/constants";
import { InfoPage, InfoSection, contactLine } from "@/components/ui/InfoPage";

export const metadata: Metadata = {
  title: "Privacy notice",
  description: "What CrimeWatch Kochi collects, who can see it, how AI processing works, how long data is kept and how to ask for deletion.",
};

export default function PrivacyPage() {
  return (
    <InfoPage
      title="Privacy notice"
      updated="31 December 2026"
      intro={<p>We collect as little as we need to run a moderated awareness platform, and we never show your identity publicly.</p>}
    >
      <InfoSection id="collect" title="What we collect">
        <ul>
          <li>
            <strong>Account (optional):</strong> your name, email address and a password, stored only as a bcrypt hash. You get a public alias such as
            &ldquo;Citizen-4821&rdquo;, which you can change to a nickname. Your name and email are never shown publicly. If you add a profile picture, only you can see it.
          </li>
          <li>
            <strong>Reports:</strong> title, description, category, the area you choose, the time you observed it (optional) and a tracking code. If you add a map
            pin, it is rounded to about 100 metres before it is saved.
          </li>
          <li>
            <strong>Area scan (optional):</strong> if you allow it, your browser uses your location to find the nearest area. This happens on your device. Only the name of the area is sent to
            us, never your location.
          </li>
          <li>
            <strong>Nearby alerts (Android app, optional):</strong> if you turn them on, your phone uses your location, also when the app is closed, to notice when you come near an area. This happens on your phone. We send it the texts for all areas and never receive your location. You can turn this off in the app at any time.
          </li>
          <li>
            <strong>Emergency SOS (optional):</strong> when you press SOS, your location goes to us until you end it. With your name, email and phone number from your account, it is shown to our admin and police accounts. The accounts you chose as trusted contacts see it too, without your email. We delete SOS alerts after 30 days. Phone numbers you add for WhatsApp and SMS stay on your device.
          </li>
          <li>
            <strong>Trusted contacts (optional):</strong> we store which accounts you choose. They are told your name, and can take themselves off your list. If you send a live walk to them, we keep its link for up to 12 hours, so in that case we could read it.
          </li>
          <li>
            <strong>Walk With Me (optional):</strong> to find the way, your starting point and destination pass through our server to the FOSSGIS route service, without your name or IP address. We do not save them.
          </li>
          <li>
            <strong>Walk With Me, live sharing (optional):</strong> only if you share a walk, your phone encrypts your location, route and timer and sends them to us. The key is only in the link you send, so we cannot read them. Everyone with the link can. When you stop, your location is replaced by a short note. The link stops working after 1 hour, or 6 hours after the last update, and the entry is deleted later.
          </li>
          <li>
            <strong>Safety assistant (optional):</strong> we use your question and the area you choose to answer you, and we do not save them. If you use your location, the nearest area is found on your device and only its name is sent to us.
          </li>
          <li>
            <strong>Phone notifications (optional):</strong> if you turn them on, we store the address your browser gives us for sending them, and your language. They pass encrypted through your browser&apos;s
            push service, such as Google, Apple, Mozilla or Microsoft. Turning them off deletes the address.
          </li>
          <li>
            <strong>Images (optional):</strong> re-encoded on our server. All metadata, including camera location (EXIF/GPS), is removed before the image is saved.
          </li>
          <li>
            <strong>Contact details (optional):</strong> if you give a way to reach you on a report, only moderators can see it. It is never published, sent to police or sent to
            the AI service.
          </li>
          <li>
            <strong>Comments, reactions and flags</strong> that you make while signed in.
          </li>
          <li>
            <strong>Technical:</strong> a session cookie (HTTP-only, valid for {SESSION_TTL_DAYS} days). To limit spam, we keep a scrambled code made from your IP address
            for a short time. The address itself is not written to our database.
          </li>
        </ul>
        <p>
          The website runs on Vercel, and the database and images are stored with Supabase in London, United Kingdom. Both process data on our behalf and may keep short-term
          technical logs, which can include IP addresses.
        </p>
        <p>We do not use advertising or analytics trackers. The map loads from OpenFreeMap (tiles.openfreemap.org), which receives your IP address like any website you visit.</p>
      </InfoSection>

      <InfoSection id="who" title="Who can see what">
        <ul>
          <li>
            <strong>Public:</strong> published posts (moderator-edited), your alias, comments and reaction counts. If you added a map pin, the approximate spot shows on the safety map once
            your report is published. A moderator can remove it first.
          </li>
          <li>
            <strong>Moderators (admins):</strong> the original report, optional contact details, account details and the audit log, so they can review and protect the platform.
          </li>
          <li>
            <strong>Police viewers:</strong> only reports a moderator has referred, in their edited form, with the approximate pin if there is one. They also see how many reports are waiting, but not
            what they say. Never your name, alias, email, contact details or tracking code. Only when you press SOS do they see who you are.
          </li>
        </ul>
      </InfoSection>

      <InfoSection id="ai" title="AI processing">
        <p>
          To help moderators, new reports and comments are checked automatically. If the operator has set up the Anthropic Claude API, the check is done by Claude. Otherwise it is
          done by fixed rules inside this website, and no AI service receives the text.
        </p>
        <ul>
          <li>
            <strong>Sent to Claude:</strong> only the text needed for analysis. That means the report title and description with its category and area name, the text of a
            comment, and, for area insights, the already-reviewed public summaries.
          </li>
          <li>
            <strong>Safety assistant:</strong> if Claude is set up, your question, the last few messages of the chat and the reviewed information about the area are sent to it. Phone numbers, email addresses and house numbers that we recognise are removed first. Otherwise you get prepared answers from this website.
          </li>
          <li>
            <strong>Safety score:</strong> if Claude is set up, the published summaries of an area&apos;s checked reports are sent to it, so it can explain the score. They are already public.
          </li>
          <li>
            <strong>Never sent:</strong> account names, emails, passwords, contact details, IP addresses, tracking codes or images.
          </li>
          <li>
            The AI only gives advice: a suggested category, a neutral summary and flags such as &ldquo;contains a phone number&rdquo;. It never publishes, rejects or contacts
            anyone. A person makes every decision, and the AI output is labelled as Claude or local analysis.
          </li>
          <li>Anthropic processes API requests under its commercial terms and privacy policy.</li>
        </ul>
      </InfoSection>

      <InfoSection id="retention" title="How long we keep data">
        <ul>
          <li>Accounts are kept until you ask us to delete them. Expired sessions are removed automatically.</li>
          <li>
            Reports and comments are kept while the platform runs. Removed posts and comments are hidden from everyone at once, but kept internally (soft-deleted) so moderation
            decisions remain traceable.
          </li>
          <li>The moderation audit log records who took which action and when. It cannot be edited and is kept for accountability.</li>
          <li>Images are deleted from the server when a moderator removes them from a report.</li>
        </ul>
      </InfoSection>

      <InfoSection id="rights" title="Deleting your data">
        <p>
          To have your account and personal data deleted, {contactLine()}. A moderator will:
        </p>
        <ul>
          <li>erase your name, nickname, email and profile picture and disable the account;</li>
          <li>sign you out everywhere;</li>
          <li>remove contact details from your reports and unlink them from you.</li>
        </ul>
        <p>Published posts stay up in their already-anonymised form. Ask if you also want a specific post removed.</p>
      </InfoSection>
    </InfoPage>
  );
}
