import "server-only";

const isProd = process.env.NODE_ENV === "production";

/** Public base URL used in email links, e.g. https://soundtwin.app (no trailing slash). */
export function appUrl(): string {
  const url = process.env.APP_URL?.replace(/\/+$/, "");
  if (url) return url;
  if (isProd) throw new Error("APP_URL must be set in production (used for links in emails).");
  return "http://localhost:3000";
}

/** Secret for signing sessions and unsubscribe links. Read lazily so `next build` doesn't need it. */
export function authSecret(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    if (isProd) throw new Error("AUTH_SECRET must be set to at least 32 characters in production.");
    return new TextEncoder().encode("dev-only-secret-change-me-in-env-local-please");
  }
  return new TextEncoder().encode(s);
}

/** SMTP is usable: a host is set, and if a username is set, its password is too. */
export function smtpConfigured(): boolean {
  return !!process.env.SMTP_HOST && (!process.env.SMTP_USER || !!process.env.SMTP_PASS);
}

/**
 * Whether users must confirm their email before being matched.
 * Defaults to on only when SMTP is configured (no point requiring a link nobody can receive).
 * Override with REQUIRE_EMAIL_VERIFICATION=true|false.
 */
export function emailVerificationRequired(): boolean {
  const v = process.env.REQUIRE_EMAIL_VERIFICATION;
  if (v === "true") return true;
  if (v === "false") return false;
  return smtpConfigured();
}

/** Email is sent when SMTP is configured; in development without SMTP, emails print to the terminal. */
export function emailEnabled(): boolean {
  return smtpConfigured() || !isProd;
}

export const IS_PROD = isProd;
