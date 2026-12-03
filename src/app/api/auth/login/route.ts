import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { LoginSchema } from "@/lib/schemas";
import { enforce } from "@/lib/ratelimit";
import { clientIp, readJson } from "@/lib/request";

// Compared against when the email doesn't exist, so response time doesn't reveal which emails are registered.
const DUMMY_HASH = "$2b$11$bDW76jxkVhwFSqS.fIL1Fe98dzqIPlSrWnNAyjRj1Ftf9V7F5DMsK";

export async function POST(req: Request) {
  const parsed = LoginSchema.safeParse(await readJson(req));
  if (!parsed.success) return NextResponse.json({ error: "Enter your email and password" }, { status: 400 });
  const { email, password } = parsed.data;

  const limited = enforce(["loginPerIp", clientIp(req)], ["loginPerEmail", email]);
  if (limited) return limited;

  const user = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email) as
    | { id: number; password_hash: string }
    | undefined;
  const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) return NextResponse.json({ error: "Wrong email or password" }, { status: 401 });

  await createSession(user.id);
  const onboarded = db.prepare("SELECT 1 FROM twin_claims WHERE user_id = ?").get(user.id);
  return NextResponse.json({ ok: true, next: onboarded ? "/matches" : "/onboarding" });
}
