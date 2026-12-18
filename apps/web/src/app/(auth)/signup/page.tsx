import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { SignupForm } from "@/components/auth/signup-form";
import { formatAuthError, sanitizeNextClientUrl } from "@/components/url-safety";

export const metadata: Metadata = {
  title: "Sign up",
  description: "Create your free Panelist account to organize, judge, or participate in events.",
};

async function SignupContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const nextUrl = sanitizeNextClientUrl(params.next);
  const authError = formatAuthError(params.error);
  const loginHref = params.next
    ? `/login?next=${encodeURIComponent(nextUrl)}`
    : "/login";

  return (
    <>
      <RedirectIfSignedIn nextUrl={nextUrl} />
      <SignupForm
        key={`${nextUrl}:${authError ?? ""}`}
        nextUrl={nextUrl}
        initialError={authError}
      />
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={loginHref} className="underline underline-offset-4 hover:text-foreground">
          Sign in
        </Link>
      </p>
    </>
  );
}

export default function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">Panelist</h1>
          <p className="text-muted-foreground text-sm">
            Create your account
          </p>
        </div>
        <Suspense
          fallback={
            <>
              <SignupForm />
              <p className="text-center text-sm text-muted-foreground">
                Already have an account?{" "}
                <Link href="/login" className="underline underline-offset-4 hover:text-foreground">
                  Sign in
                </Link>
              </p>
            </>
          }
        >
          <SignupContent searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
