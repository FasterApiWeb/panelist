import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { LoginForm } from "@/components/auth/login-form";
import { formatAuthError, sanitizeNextClientUrl } from "@/components/url-safety";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Panelist with magic link, Google, or GitHub.",
};

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const nextUrl = sanitizeNextClientUrl(params.next);
  const authError = formatAuthError(params.error);
  const signupHref = params.next
    ? `/signup?next=${encodeURIComponent(nextUrl)}`
    : "/signup";

  return (
    <>
      <RedirectIfSignedIn nextUrl={nextUrl} />
      <LoginForm
        key={`${nextUrl}:${authError ?? ""}`}
        nextUrl={nextUrl}
        initialError={authError}
      />
      <p className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link href={signupHref} className="underline underline-offset-4 hover:text-foreground">
          Sign up
        </Link>
      </p>
    </>
  );
}

export default function LoginPage({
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
            Sign in to run, enter and judge events
          </p>
        </div>
        <Suspense
          fallback={
            <>
              <LoginForm />
              <p className="text-center text-sm text-muted-foreground">
                Don&apos;t have an account?{" "}
                <Link href="/signup" className="underline underline-offset-4 hover:text-foreground">
                  Sign up
                </Link>
              </p>
            </>
          }
        >
          <LoginContent searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
