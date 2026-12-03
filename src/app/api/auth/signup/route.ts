import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { SignupSchema } from "@/lib/schemas";
import { enforce } from "@/lib/ratelimit";
import { clientIp, readJson } from "@/lib/request";
import { sendVerificationEmail } from "@/lib/emails";

export async function POST(req: Request) {
  const limited = enforce(["signupPerIp", clientIp(req)]);
  if (limited) return limited;

  const parsed = SignupSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { email, password, displayName } = parsed.data;
  const exists = db.prepare("SELECT 1 FROM users WHERE email = ?").get(email);
  if (exists) return NextResponse.json({ error: "An account with that email already exists. Try logging in." }, { status: 409 });

  const hash = await bcrypt.hash(password, 11);
  let userId: number;
  try {
    const res = db.prepare("INSERT INTO users (email, password_hash, display_name) VALUES (?, ?, ?)").run(email, hash, displayName);
    userId = Number(res.lastInsertRowid);
  } catch {
    // Unique constraint race between two simultaneous signups.
    return NextResponse.json({ error: "An account with that email already exists. Try logging in." }, { status: 409 });
  }
  sendVerificationEmail(userId);
  await createSession(userId);
  return NextResponse.json({ ok: true });
}
