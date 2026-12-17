"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { authClient, authErrorFrom } from "@/lib/better-auth/client";

export interface ConnectedAccountItem {
  id: string;
  providerId: string;
  accountId: string;
  email?: string | null;
  createdAt: string;
}

interface LegacyIdentityItem {
  id: string;
  provider: string;
  providerUid: string;
  email: string | null;
  verified: boolean;
  createdAt: string;
}

interface ConnectedAccountsProps {
  accounts?: ConnectedAccountItem[];
  /** @deprecated Pass `accounts` (Better Auth Account shape) instead. */
  identities?: LegacyIdentityItem[];
  userEmail: string;
}

const PROVIDERS = [
  {
    id: "google",
    name: "Google",
    description: "Sign in with your Google account",
    icon: GoogleIcon,
    oauthProvider: "google" as const,
  },
  {
    id: "github",
    name: "GitHub",
    description: "Sign in with your GitHub account",
    icon: GitHubIcon,
    oauthProvider: "github" as const,
  },
] as const;

type OAuthProvider = (typeof PROVIDERS)[number]["oauthProvider"];

export function ConnectedAccounts({
  accounts,
  identities,
  userEmail,
}: ConnectedAccountsProps) {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const normalizedAccounts: ConnectedAccountItem[] =
    accounts ??
    (identities ?? []).map((identity) => ({
      id: identity.id,
      providerId: identity.provider,
      accountId: identity.providerUid,
      email: identity.email,
      createdAt: identity.createdAt,
    }));

  async function handleConnect(provider: OAuthProvider) {
    setLoading(provider);
    setError(null);
    const error = await authErrorFrom(
      authClient.linkSocial({ provider, callbackURL: "/settings" }),
      "Could not connect the account",
    );
    if (error) {
      setError(error);
      setLoading(null);
    }
  }

  async function handleDisconnect(providerId: string, accountRecordId: string) {
    setLoading(providerId);
    setError(null);
    const error = await authErrorFrom(
      authClient.unlinkAccount({ accountId: accountRecordId }),
      "Could not disconnect the account",
    );
    if (error) {
      setError(error);
    } else {
      router.refresh();
    }
    setLoading(null);
  }

  function findAccount(providerId: string) {
    return normalizedAccounts.find((a) => a.providerId === providerId);
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Connected Accounts</CardTitle>
          <CardDescription>
            Link accounts to sign in with different providers and enrich your profile
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-md border p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted">
                  <EmailIcon />
                </div>
                <div>
                  <p className="text-sm font-medium">Email (Magic Link)</p>
                  <p className="text-xs text-muted-foreground">{userEmail}</p>
                </div>
              </div>
              <Badge variant="secondary">Primary</Badge>
            </div>
          </div>

          {PROVIDERS.map((provider) => {
            const account = findAccount(provider.id);
            const Icon = provider.icon;

            return (
              <div key={provider.id} className="rounded-md border p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted">
                      <Icon />
                    </div>
                    <div>
                      <p className="text-sm font-medium">{provider.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {account
                          ? account.email || "Connected"
                          : provider.description}
                      </p>
                    </div>
                  </div>
                  {account ? (
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className="text-green-700 border-green-500/50 dark:text-green-400"
                      >
                        Connected
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDisconnect(provider.id, account.id)}
                        disabled={loading === provider.id}
                      >
                        Disconnect
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleConnect(provider.oauthProvider)}
                      disabled={loading === provider.id}
                    >
                      {loading === provider.id ? "Connecting..." : "Connect"}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}

          <div className="rounded-md border border-dashed p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted">
                  <LinkedInIcon />
                </div>
                <div>
                  <p className="text-sm font-medium">LinkedIn</p>
                  <p className="text-xs text-muted-foreground">
                    Add your LinkedIn URL in your profile links above
                  </p>
                </div>
              </div>
              <Badge variant="outline">Manual</Badge>
            </div>
          </div>

          <div className="rounded-md border border-dashed p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted">
                  <OrcidIcon />
                </div>
                <div>
                  <p className="text-sm font-medium">ORCID</p>
                  <p className="text-xs text-muted-foreground">
                    Add your ORCID iD in your profile links above
                  </p>
                </div>
              </div>
              <Badge variant="outline">Manual</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Connected accounts let you sign in with any linked provider and help verify your identity across the platform.
      </p>
    </div>
  );
}

function EmailIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24">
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
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="#0A66C2">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

function OrcidIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="#A6CE39">
      <path d="M12 0C5.372 0 0 5.372 0 12s5.372 12 12 12 12-5.372 12-12S18.628 0 12 0zM7.369 4.378c.525 0 .947.431.947.947s-.422.947-.947.947a.95.95 0 0 1-.947-.947c0-.525.422-.947.947-.947zm-.722 3.038h1.444v10.041H6.647V7.416zm3.562 0h3.9c3.712 0 5.344 2.653 5.344 5.025 0 2.578-2.016 5.025-5.325 5.025h-3.919V7.416zm1.444 1.303v7.444h2.297c3.272 0 4.022-2.484 4.022-3.722 0-2.016-1.284-3.722-3.956-3.722h-2.363z" />
    </svg>
  );
}
