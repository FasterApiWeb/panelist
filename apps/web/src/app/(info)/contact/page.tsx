import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the Panelist team for support, partnerships, or feedback.",
};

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

      <div className="grid gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted-foreground">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
              General inquiries
            </CardTitle>
          </CardHeader>
          <CardContent>
            <a href="mailto:hello@panelist.app" className="text-primary hover:underline font-medium">
              hello@panelist.app
            </a>
            <p className="text-sm text-muted-foreground mt-2">
              Questions about the platform, feature requests, partnerships, or general feedback.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted-foreground">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              Security &amp; privacy
            </CardTitle>
          </CardHeader>
          <CardContent>
            <a href="mailto:privacy@panelist.app" className="text-primary hover:underline font-medium">
              privacy@panelist.app
            </a>
            <p className="text-sm text-muted-foreground mt-2">
              Data privacy questions, account deletion requests, or security concerns.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted-foreground">
                <circle cx="12" cy="12" r="10" />
                <path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              Support
            </CardTitle>
          </CardHeader>
          <CardContent>
            <a href="mailto:support@panelist.app" className="text-primary hover:underline font-medium">
              support@panelist.app
            </a>
            <p className="text-sm text-muted-foreground mt-2">
              Technical issues, bug reports, or help with your account or events.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted-foreground">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
              Legal
            </CardTitle>
          </CardHeader>
          <CardContent>
            <a href="mailto:legal@panelist.app" className="text-primary hover:underline font-medium">
              legal@panelist.app
            </a>
            <p className="text-sm text-muted-foreground mt-2">
              Legal questions, DMCA notices, or terms of service inquiries.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="rounded-xl border bg-muted/40 p-6 text-center space-y-2">
        <p className="text-sm text-muted-foreground">
          We typically respond within 1-2 business days.
        </p>
      </div>
    </div>
  );
}
