import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { enforce } from "@/lib/ratelimit";
import { sendVerificationEmail } from "@/lib/emails";

export async function POST() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (user.verified) return NextResponse.json({ ok: true, alreadyVerified: true });
  const limited = enforce(["resendVerifyPerUser", user.id]);
  if (limited) return limited;
  sendVerificationEmail(user.id);
  return NextResponse.json({ ok: true });
}
