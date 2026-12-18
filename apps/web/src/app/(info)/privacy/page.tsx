import type { Metadata } from "next";
import { ContactEmail } from "@/components/layout/contact-email";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Panelist collects, uses, and protects your personal information.",
};

export default function PrivacyPage() {
  return (
    <article className="max-w-none space-y-4 text-sm sm:text-base leading-relaxed text-foreground/90 [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-foreground [&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-foreground [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_li]:leading-relaxed [&_strong]:font-semibold [&_strong]:text-foreground">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
        </div>
        <p className="text-sm text-muted-foreground">Last updated: December 1, 2026</p>
      </div>

      <p>
        Panelist (&ldquo;we,&rdquo; &ldquo;our,&rdquo; or &ldquo;us&rdquo;) is committed to protecting
        your privacy. This Privacy Policy explains how we collect, use, and
        safeguard your information when you use our platform.
      </p>

      <h2>1. Information we collect</h2>
      <h3>Account information</h3>
      <p>
        When you create an account, we collect your name, email address, and
        optional profile information such as your bio, skills, city, and social
        links. If you sign in through Google or GitHub, we receive your name and
        email from those providers.
      </p>
      <h3>Event data</h3>
      <p>
        We collect information you provide when creating events, joining teams,
        submitting projects, or judging submissions. This includes project
        titles, descriptions, repository URLs, demo links, and scores.
      </p>
      <h3>Usage data</h3>
      <p>
        We automatically collect basic usage information such as page views,
        browser type, and device information to improve our service.
      </p>

      <h2>2. How we use your information</h2>
      <ul>
        <li>To provide and maintain the Panelist platform</li>
        <li>To manage your account and event participation</li>
        <li>To display your public profile and event history</li>
        <li>To generate certificates and leaderboards</li>
        <li>To send important service-related notifications</li>
        <li>To improve our platform and develop new features</li>
      </ul>

      <h2>3. Information sharing</h2>
      <p>
        We do not sell your personal information. We share information only in
        the following circumstances:
      </p>
      <ul>
        <li><strong>Public profiles</strong> — Your name, handle, bio, and event participation history are visible to other users unless you set your profile to private.</li>
        <li><strong>Event context</strong> — Your submissions, scores, and team membership are visible to event organizers and judges as needed for the event.</li>
        <li><strong>Service providers</strong> — We use third-party services (hosting, authentication, database) to operate the platform. These providers only access your data as needed to perform their services.</li>
        <li><strong>Legal requirements</strong> — We may disclose information if required by law or to protect our rights and safety.</li>
      </ul>

      <h2>4. Data security</h2>
      <p>
        We use industry-standard security measures to protect your data,
        including encrypted connections (HTTPS), secure authentication, and
        access controls. However, no method of transmission over the internet
        is 100% secure.
      </p>

      <h2>5. Your rights</h2>
      <p>You have the right to:</p>
      <ul>
        <li>Access and update your personal information through your Settings page</li>
        <li>Set your profile to private to hide your participation history</li>
        <li>Request deletion of your account and associated data</li>
        <li>Export your data</li>
      </ul>

      <h2>6. Cookies</h2>
      <p>
        We use essential cookies to maintain your session and preferences (such
        as your role and theme selection). We do not use third-party tracking
        cookies.
      </p>

      <h2>7. Changes to this policy</h2>
      <p>
        We may update this Privacy Policy from time to time. We will notify you
        of any material changes by posting the new policy on this page and
        updating the &ldquo;Last updated&rdquo; date.
      </p>

      <h2>8. Contact</h2>
      <p>
        If you have questions about this Privacy Policy, please contact us at{" "}
        <ContactEmail />.
      </p>
    </article>
  );
}
