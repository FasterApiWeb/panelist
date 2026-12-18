import type { Metadata } from "next";
import { ContactEmail } from "@/components/layout/contact-email";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms and conditions for using the Panelist platform.",
};

export default function TermsPage() {
  return (
    <article className="max-w-none space-y-4 text-sm sm:text-base leading-relaxed text-foreground/90 [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-foreground [&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-foreground [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_li]:leading-relaxed [&_strong]:font-semibold [&_strong]:text-foreground">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary">
              <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Terms of Service</h1>
        </div>
        <p className="text-sm text-muted-foreground">Last updated: December 1, 2026</p>
      </div>

      <p>
        These Terms of Service (&ldquo;Terms&rdquo;) govern your use of the Panelist
        platform. By creating an account or using our services, you agree to
        these Terms.
      </p>

      <h2>1. Accounts</h2>
      <p>
        You must provide accurate information when creating an account. You are
        responsible for maintaining the security of your account and for all
        activities that occur under it. You must be at least 18 years old to
        use Panelist.
      </p>

      <h2>2. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>Use Panelist for any unlawful purpose</li>
        <li>Submit plagiarized or fraudulent content</li>
        <li>Harass, abuse, or threaten other users</li>
        <li>Attempt to gain unauthorized access to the platform</li>
        <li>Interfere with the proper functioning of the service</li>
        <li>Manipulate judging results or scores</li>
        <li>Create multiple accounts to circumvent rules or restrictions</li>
      </ul>

      <h2>3. Content</h2>
      <p>
        You retain ownership of content you submit to Panelist (projects,
        descriptions, media). By submitting content, you grant Panelist a
        non-exclusive, worldwide license to display, distribute, and promote
        your content within the platform for the purpose of operating the
        service (such as displaying submissions to judges, publishing
        leaderboards, and generating certificates).
      </p>

      <h2>4. Events</h2>
      <p>
        Event organizers are responsible for the rules, conduct, and outcomes
        of their events. Panelist provides the tools but does not guarantee the
        fairness or quality of any specific event. Organizers must comply with
        applicable laws and regulations.
      </p>

      <h2>5. Judging</h2>
      <p>
        Judges must score projects honestly and declare conflicts of interest.
        Results determined through Panelist are advisory to event organizers,
        who retain final authority over rankings and awards.
      </p>

      <h2>6. Termination</h2>
      <p>
        We may suspend or terminate your account if you violate these Terms.
        You may delete your account at any time through your Settings page.
        Upon deletion, your personal data will be removed, but anonymized
        event records (such as team names and results) may be retained.
      </p>

      <h2>7. Disclaimers</h2>
      <p>
        Panelist is provided &ldquo;as is&rdquo; without warranties of any kind. We do
        not guarantee uninterrupted service, data accuracy, or specific event
        outcomes. We are not liable for disputes between event participants,
        organizers, or judges.
      </p>

      <h2>8. Limitation of liability</h2>
      <p>
        To the maximum extent permitted by law, Panelist shall not be liable
        for any indirect, incidental, special, consequential, or punitive
        damages arising from your use of the platform.
      </p>

      <h2>9. Changes to these terms</h2>
      <p>
        We may update these Terms from time to time. Continued use of Panelist
        after changes constitutes acceptance of the updated Terms. We will
        notify users of material changes.
      </p>

      <h2>10. Contact</h2>
      <p>
        If you have questions about these Terms, please contact us at{" "}
        <ContactEmail />.
      </p>
    </article>
  );
}
