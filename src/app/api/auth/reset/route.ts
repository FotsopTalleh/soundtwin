import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { consumeToken } from "@/lib/tokens";
import { enforce } from "@/lib/ratelimit";
import { clientIp, readJson } from "@/lib/request";

const Body = z.object({
  token: z.string().min(10).max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export async function POST(req: Request) {
  const limited = enforce(["resetPerIp", clientIp(req)]);
  if (limited) return limited;
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });

  const userId = consumeToken(parsed.data.token, "reset_password");
  if (!userId) return NextResponse.json({ error: "This reset link is invalid or has expired. Request a new one." }, { status: 400 });

  const hash = await bcrypt.hash(parsed.data.password, 11);
  // Bumping token_version signs out every existing session. Clicking the emailed link also proves the address.
  db.prepare(
    "UPDATE users SET password_hash = ?, token_version = token_version + 1, email_verified_at = COALESCE(email_verified_at, datetime('now')) WHERE id = ?",
  ).run(hash, userId);
  await createSession(userId);
  return NextResponse.json({ ok: true });
}
