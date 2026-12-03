import Link from "next/link";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { consumeToken } from "@/lib/tokens";
import { matchAndNotify } from "@/lib/emails";
import { MessageScreen } from "@/components/MessageScreen";

export const dynamic = "force-dynamic";

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  let userId = token ? consumeToken(token, "verify_email") : null;

  // A mail scanner may have opened the link first. If this browser's user is already verified, that's a success.
  if (!userId) {
    const me = await getUser();
    if (me?.verified) userId = me.id;
  }

  if (!userId) {
    return (
      <MessageScreen variant="coral" color="var(--coral)" title="That link didn't work" sub="It may have expired or already been used. Log in and request a new one from Settings.">
        <Link href="/settings" className="btn btn-primary w-full">Go to settings</Link>
      </MessageScreen>
    );
  }

  db.prepare("UPDATE users SET email_verified_at = COALESCE(email_verified_at, datetime('now')) WHERE id = ?").run(userId);
  // Now that they're verified, look for their twin straight away.
  const found = await matchAndNotify(userId);
  const onboarded = !!db.prepare("SELECT 1 FROM twin_claims WHERE user_id = ?").get(userId);

  return (
    <MessageScreen
      variant="lime"
      color="var(--lime)"
      title="Email confirmed"
      sub={
        !onboarded
          ? "Next, tell us about you and your twin."
          : found
            ? "We found possible twins for you already."
            : "You're in the pool. We'll email you the moment your twin shows up."
      }
    >
      <Link href={onboarded ? "/matches" : "/onboarding"} className="btn btn-primary w-full">
        {onboarded ? "See my matches" : "Continue setup"}
      </Link>
    </MessageScreen>
  );
}
