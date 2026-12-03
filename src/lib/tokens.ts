import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./db";
import { authSecret } from "./env";

export type TokenPurpose = "verify_email" | "reset_password";

const TTL_MS: Record<TokenPurpose, number> = {
  verify_email: 48 * 60 * 60 * 1000,
  reset_password: 60 * 60 * 1000,
};

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Create a one-time token. Only its hash is stored; earlier unused tokens for the same purpose are invalidated. */
export function issueToken(userId: number, purpose: TokenPurpose): string {
  const token = randomBytes(32).toString("base64url");
  db.prepare("UPDATE auth_tokens SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL").run(
    Date.now(),
    userId,
    purpose,
  );
  db.prepare("INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at) VALUES (?, ?, ?, ?)").run(
    userId,
    purpose,
    sha256(token),
    Date.now() + TTL_MS[purpose],
  );
  return token;
}

/** Validate and burn a token. Returns the user id, or null if it's invalid, expired or already used. */
export function consumeToken(token: string, purpose: TokenPurpose): number | null {
  if (!token || token.length > 200) return null;
  const now = Date.now();
  const row = db
    .prepare(
      `UPDATE auth_tokens SET used_at = ?
       WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?
       RETURNING user_id`,
    )
    .get(now, sha256(token), purpose, now) as { user_id: number } | undefined;
  return row?.user_id ?? null;
}

/** Long-lived signed link for one-click unsubscribe (no DB row needed). */
export async function unsubscribeToken(userId: number): Promise<string> {
  return new SignJWT({ uid: userId, p: "unsub" }).setProtectedHeader({ alg: "HS256" }).sign(authSecret());
}

export async function readUnsubscribeToken(token: string): Promise<number | null> {
  try {
    const { payload } = await jwtVerify(token, authSecret());
    return payload.p === "unsub" ? Number(payload.uid) : null;
  } catch {
    return null;
  }
}

export function pruneTokens() {
  db.prepare("DELETE FROM auth_tokens WHERE expires_at < ?").run(Date.now() - 7 * 24 * 60 * 60 * 1000);
}
