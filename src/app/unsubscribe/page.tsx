import Link from "next/link";
import { readUnsubscribeToken } from "@/lib/tokens";
import { MessageScreen } from "@/components/MessageScreen";
import { UnsubscribeButton } from "@/components/UnsubscribeButton";

export const dynamic = "force-dynamic";

// Opening the link only shows a button. Email security scanners open links automatically,
// so unsubscribing on GET would switch people's emails off without them asking.
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const valid = token ? !!(await readUnsubscribeToken(token)) : false;

  return valid ? (
    <MessageScreen variant="violet" color="var(--violet-soft)" title="Turn off match emails?" sub="You'll still see matches in the app. You can turn emails back on any time in Settings.">
      <UnsubscribeButton token={token!} />
    </MessageScreen>
  ) : (
    <MessageScreen variant="coral" color="var(--coral)" title="That link didn't work" sub="Log in and turn off match emails from Settings instead.">
      <Link href="/settings" className="btn btn-primary w-full">Go to settings</Link>
    </MessageScreen>
  );
}
