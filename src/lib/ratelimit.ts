import "server-only";
import { NextResponse } from "next/server";
import { db } from "./db";

/**
 * Fixed-window rate limits stored in SQLite, so they survive restarts.
 * Every limit used in the app is defined here in one place.
 */
export const LIMITS = {
  signupPerIp: { max: 5, windowSec: 60 * 60 },
  loginPerIp: { max: 30, windowSec: 15 * 60 },
  loginPerEmail: { max: 8, windowSec: 15 * 60 },
  forgotPerIp: { max: 10, windowSec: 60 * 60 },
  forgotPerEmail: { max: 3, windowSec: 60 * 60 },
  resetPerIp: { max: 20, windowSec: 60 * 60 },
  resendVerifyPerUser: { max: 3, windowSec: 60 * 60 },
  extractPerUserHour: { max: 10, windowSec: 60 * 60 },
  extractPerUserDay: { max: 25, windowSec: 24 * 60 * 60 },
  extractGlobalDay: { max: Number(process.env.EXTRACT_DAILY_LIMIT ?? 1000), windowSec: 24 * 60 * 60 },
  profileSavePerUser: { max: 20, windowSec: 60 * 60 },
  matchActionPerUser: { max: 60, windowSec: 60 * 60 },
  messageBurstPerUser: { max: 20, windowSec: 30 },
  messageDailyPerUser: { max: 1000, windowSec: 24 * 60 * 60 },
  matchEmailsPerUserDay: { max: 10, windowSec: 24 * 60 * 60 },
  deleteAccountPerUser: { max: 5, windowSec: 60 * 60 },
} as const;

export type LimitName = keyof typeof LIMITS;

export type LimitResult = { ok: true } | { ok: false; retryAfterSec: number };

const upsert = () =>
  db.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
     ON CONFLICT(key) DO UPDATE SET
       count        = CASE WHEN rate_limits.window_start <= ? THEN 1 ELSE rate_limits.count + 1 END,
       window_start = CASE WHEN rate_limits.window_start <= ? THEN excluded.window_start ELSE rate_limits.window_start END
     RETURNING window_start, count`,
  );

/** Count one hit against `name` for `subject` (an IP, user id or email). */
export function hit(name: LimitName, subject: string | number): LimitResult {
  const { max, windowSec } = LIMITS[name];
  const now = Date.now();
  const windowMs = windowSec * 1000;
  const expired = now - windowMs;
  const row = upsert().get(`${name}:${subject}`, now, expired, expired) as { window_start: number; count: number };
  if (row.count <= max) return { ok: true };
  return { ok: false, retryAfterSec: Math.max(1, Math.ceil((row.window_start + windowMs - now) / 1000)) };
}

/** Check several limits; returns a 429 response for the first one exceeded, or null if all pass. */
export function enforce(...checks: Array<[LimitName, string | number]>): NextResponse | null {
  for (const [name, subject] of checks) {
    const r = hit(name, subject);
    if (!r.ok) return tooMany(r.retryAfterSec);
  }
  return null;
}

export function tooMany(retryAfterSec: number, message?: string): NextResponse {
  const mins = Math.ceil(retryAfterSec / 60);
  return NextResponse.json(
    { error: message ?? `Too many attempts. Try again in ${mins <= 1 ? "a minute" : `${mins} minutes`}.` },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}

/** Drop expired windows. Called periodically by the background worker. */
export function pruneRateLimits() {
  const longest = Math.max(...Object.values(LIMITS).map((l) => l.windowSec)) * 1000;
  db.prepare("DELETE FROM rate_limits WHERE window_start < ?").run(Date.now() - longest);
}
