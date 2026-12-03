import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMatch } from "@/lib/matches";
import { Chat } from "@/components/Chat";

export const dynamic = "force-dynamic";

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const match = getMatch(user.id, Number((await params).id));
  if (!match || !match.mutual) notFound();
  return <Chat match={match} />;
}
