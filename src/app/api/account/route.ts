import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { destroySession, getUser } from "@/lib/auth";
import { enforce } from "@/lib/ratelimit";
import { readJson } from "@/lib/request";

const Prefs = z.object({ notifyMatches: z.boolean() });

export async function PATCH(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = Prefs.safeParse(await readJson(req));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  db.prepare("UPDATE users SET notify_matches = ? WHERE id = ?").run(parsed.data.notifyMatches ? 1 : 0, user.id);
  return NextResponse.json({ ok: true });
}

const Del = z.object({ password: z.string().min(1) });

/** Permanently delete the account and everything tied to it (profile, matches, messages). */
export async function DELETE(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const limited = enforce(["deleteAccountPerUser", user.id]);
  if (limited) return limited;
  const parsed = Del.safeParse(await readJson(req));
  if (!parsed.success) return NextResponse.json({ error: "Enter your password to confirm" }, { status: 400 });
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id) as { password_hash: string };
  if (!(await bcrypt.compare(parsed.data.password, row.password_hash))) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  db.prepare("DELETE FROM users WHERE id = ?").run(user.id); // ON DELETE CASCADE removes the rest
  await destroySession();
  return NextResponse.json({ ok: true });
}
