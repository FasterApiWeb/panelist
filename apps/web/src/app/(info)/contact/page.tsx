import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ContactEmail } from "@/components/layout/contact-email";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the Panelist team for support, partnerships, or feedback.",
};

const TOPICS = [
  {
    title: "General inquiries",
    body: "Questions about the platform, feature requests, partnerships, or general feedback.",
  },
  {
    title: "Privacy & security",
    body: "Data privacy questions, account deletion requests, or security concerns.",
  },
  {
    title: "Support",
    body: "Technical issues, bug reports, or help with your account or events.",
  },
  {
    title: "Legal",
    body: "Legal questions, DMCA notices, or terms of service inquiries.",
  },
];

export default function ContactPage() {
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
              <polyline points="22,6 12,13 2,6" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Contact Us</h1>
        </div>
        <p className="text-muted-foreground text-lg">
          Have a question, feature request, or need help? We&apos;d love to hear from you.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Email us</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <ContactEmail className="text-primary hover:underline font-medium" />
          </div>
          <ul className="grid gap-5 border-t pt-5 sm:grid-cols-2">
            {TOPICS.map((topic) => (
              <li key={topic.title} className="space-y-1">
                <p className="text-sm font-medium">{topic.title}</p>
                <p className="text-sm text-muted-foreground">{topic.body}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="rounded-xl border bg-muted/40 p-6 text-center space-y-2">
        <p className="text-sm text-muted-foreground">
          {process.env.CONTACT_EMAIL?.trim()
            ? "We typically respond within 1-2 business days."
            : "Our public support email address is being finalized and will be listed here soon."}
        </p>
      </div>
    </div>
  );
}
