export const DEFAULT_POST_AUTH_PATH = "/dashboard";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  auth: "Sign-in failed. Please try again.",
  access_denied: "Access was denied by the sign-in provider.",
  unable_to_link_account:
    "Could not link that account. Please sign in with your original method.",
  account_not_linked:
    "An account with this email already exists. Sign in once with the email link below, then Google and GitHub will connect automatically.",
  unable_to_create_user: "Could not create your account. Please try again.",
  email_not_found: "No email address was returned by the sign-in provider.",
  invalid_token: "Your sign-in link is invalid. Please request a new one.",
  expired_token: "Your sign-in link has expired. Please request a new one.",
  state_mismatch: "Your sign-in session expired. Please try again.",
  oauth_error: "OAuth sign-in failed. Please try again.",
};

/**
 * Validates and normalizes any user-supplied `next` redirect target on the client/RSC.
 * Mirrors `contracts/auth-rbac.ts#sanitizeNextUrl`.
 */
export function sanitizeNextClientUrl(
  raw: string | null | undefined,
  fallback: string = DEFAULT_POST_AUTH_PATH,
): string {
  if (!raw || typeof raw !== "string") return fallback;

  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return fallback;

  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) return fallback;

  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }

  if (/[\u0000-\u001F\u007F\\]/.test(decoded)) return fallback;

  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (!decoded.startsWith("/") || decoded.startsWith("//")) return fallback;

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://panelist.local");
  } catch {
    return fallback;
  }

  if (parsed.origin !== "https://panelist.local") return fallback;
  if (parsed.pathname.startsWith("//")) return fallback;

  if (parsed.pathname === "/login" || parsed.pathname === "/signup") {
    return fallback;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

/**
 * Guards external user-supplied URLs so only `http:` and `https:` schemes can render in `<a href>`.
 */
export function safeHref(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatAuthError(
  rawError: string | null | undefined,
): string | null {
  if (!rawError || typeof rawError !== "string") return null;
  const normalized = rawError.trim().toLowerCase();
  if (!normalized) return null;
  return AUTH_ERROR_MESSAGES[normalized] ?? "Authentication failed. Please try again.";
}
