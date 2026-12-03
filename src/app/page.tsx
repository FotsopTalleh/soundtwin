import Link from "next/link";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { IntroStory } from "@/components/IntroStory";

export default async function Home() {
  const user = await getUser();
  const onboarded = user ? !!db.prepare("SELECT 1 FROM twin_claims WHERE user_id = ?").get(user.id) : false;

  return (
    <IntroStory>
      {user ? (
        <Link href={onboarded ? "/matches" : "/onboarding"} className="btn btn-primary w-full">
          {onboarded ? "See your twin matches" : "Continue setup"}
        </Link>
      ) : (
        <>
          <Link href="/signup" className="btn btn-primary w-full">
            Find my twin
          </Link>
          <Link href="/login" className="btn btn-ghost w-full">
            I already have an account
          </Link>
        </>
      )}
    </IntroStory>
  );
}
