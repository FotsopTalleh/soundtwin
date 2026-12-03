import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./db";
import { authSecret, emailVerificationRequired, IS_PROD } from "./env";

const COOKIE = IS_PROD ? "__Host-st_session" : "st_session";

export type SessionUser = {
  id: number;
  email: string;
  display_name: string;
  verified: boolean;
  notify_matches: boolean;
};

/** Sessions carry the user's token_version; bumping it (password reset) signs out every device. */
export async function createSession(userId: number) {
  const row = db.prepare("SELECT token_version FROM users WHERE id = ?").get(userId) as { token_version: number };
  const token = await new SignJWT({ uid: userId, tv: row.token_version })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(authSecret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: IS_PROD,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    const row = db
      .prepare("SELECT id, email, display_name, email_verified_at, notify_matches, token_version FROM users WHERE id = ?")
      .get(Number(payload.uid)) as
      | { id: number; email: string; display_name: string; email_verified_at: string | null; notify_matches: number; token_version: number }
      | undefined;
    if (!row || row.token_version !== payload.tv) return null;
    return {
      id: row.id,
      email: row.email,
      display_name: row.display_name,
      // When verification isn't required (no email set up), everyone counts as verified.
      verified: !!row.email_verified_at || !emailVerificationRequired(),
      notify_matches: !!row.notify_matches,
    };
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}
