import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { listMatches } from "@/lib/matches";
import { MatchesList } from "@/components/MatchesList";

export const dynamic = "force-dynamic";

export default async function MatchesPage() {
  const user = await requireUser();
  const claim = db.prepare("SELECT twin_city, twin_country, twin_sign FROM twin_claims WHERE user_id = ?").get(user.id) as
    | { twin_city: string; twin_country: string; twin_sign: string }
    | undefined;
  if (!claim) redirect("/onboarding");
  return <MatchesList initial={listMatches(user.id)} me={user.display_name} verified={user.verified} email={user.email} twin={claim} />;
}
