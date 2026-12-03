import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";

/** Current profile + twin claim, used to prefill onboarding when editing. */
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const profile = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(user.id) ?? null;
  const claim = db.prepare("SELECT * FROM twin_claims WHERE user_id = ?").get(user.id) ?? null;
  return NextResponse.json({ user, profile, claim });
}
