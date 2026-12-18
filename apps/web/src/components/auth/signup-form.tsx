"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { authClient, authErrorFrom } from "@/lib/better-auth/client";
import { DEFAULT_POST_AUTH_PATH, sanitizeNextClientUrl } from "@/components/url-safety";

const ATTESTATION_ERROR =
  "You must confirm that you are at least 18 years old to create a Panelist account.";

export function SignupForm({
  nextUrl = DEFAULT_POST_AUTH_PATH,
  initialError = null,
}: {
  nextUrl?: string;
  initialError?: string | null;
} = {}) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [attested18Plus, setAttested18Plus] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const callbackURL = sanitizeNextClientUrl(nextUrl);

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    if (!attested18Plus) {
      setError(ATTESTATION_ERROR);
      return;
    }
    setLoading(true);
    setError(null);
    const error = await authErrorFrom(
      authClient.signIn.magicLink({ email, name, callbackURL }),
      "Could not send the sign-up link",
    );
    setLoading(false);
    if (error) {
      setError(error);
    } else {
      setSent(true);
    }
  }

  async function handleOAuth(provider: "google" | "github") {
    if (!attested18Plus) {
      setError(ATTESTATION_ERROR);
      return;
    }
    setError(null);
    setError(
      await authErrorFrom(
        authClient.signIn.social({
          provider,
          callbackURL,
          errorCallbackURL: `/login?next=${encodeURIComponent(callbackURL)}`,
        }),
        "Sign-up failed",
      ),
    );
  }

  if (sent) {
    return (
      <div className="rounded-lg border p-6 text-center space-y-2">
        <p className="font-medium">Check your email</p>
        <p className="text-sm text-muted-foreground">
          We sent a sign-in link to <strong>{email}</strong>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-md border p-3">
        <Checkbox
          id="attested18Plus"
          checked={attested18Plus}
          required
          aria-required="true"
          onCheckedChange={(checked) => {
            const isChecked = checked === true;
            setAttested18Plus(isChecked);
            if (isChecked && error === ATTESTATION_ERROR) {
              setError(null);
            }
          }}
        />
        <Label
          htmlFor="attested18Plus"
          className="block text-xs leading-relaxed font-normal text-muted-foreground cursor-pointer"
        >
          I confirm that I am at least 18 years old and agree to the{" "}
          <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
            Privacy Policy
          </Link>
          .
        </Label>
      </div>

      <div className="grid gap-2">
        <Button variant="outline" onClick={() => handleOAuth("google")} className="h-11 sm:h-9 w-full">
          <GoogleIcon />
          Continue with Google
        </Button>
        <Button variant="outline" onClick={() => handleOAuth("github")} className="h-11 sm:h-9 w-full">
          <GitHubIcon />
          Continue with GitHub
        </Button>
      </div>

      <div className="flex items-center gap-4">
        <Separator className="flex-1" />
        <span className="text-xs text-muted-foreground">or</span>
        <Separator className="flex-1" />
      </div>

      <form onSubmit={handleSignup} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="name">Name</Label>
          <Input
            id="name"
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 sm:h-9"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 sm:h-9"
            required
          />
        </div>
        <Button type="submit" className="h-11 sm:h-9 w-full" disabled={loading}>
          {loading ? "Sending link..." : "Sign up with email"}
        </Button>
      </form>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
    </svg>
  );
}
