import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { hit, tooMany } from "@/lib/ratelimit";
import { clientIp, readJson } from "@/lib/request";
import { sendPasswordResetEmail } from "@/lib/emails";

const Body = z.object({ email: z.string().trim().toLowerCase().email() });

export async function POST(req: Request) {
  const ipLimit = hit("forgotPerIp", clientIp(req));
  if (!ipLimit.ok) return tooMany(ipLimit.retryAfterSec);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email" }, { status: 400 });

  // Same response whether or not the account exists, so this can't be used to probe for emails.
  const user = db.prepare("SELECT id FROM users WHERE email = ?").get(parsed.data.email) as { id: number } | undefined;
  if (user && hit("forgotPerEmail", parsed.data.email).ok) sendPasswordResetEmail(user.id);
  return NextResponse.json({ ok: true });
}
