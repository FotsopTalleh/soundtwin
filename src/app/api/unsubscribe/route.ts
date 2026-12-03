import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readUnsubscribeToken } from "@/lib/tokens";

/** RFC 8058 one-click unsubscribe: mail clients POST to the List-Unsubscribe URL. */
export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const userId = await readUnsubscribeToken(token);
  if (!userId) return NextResponse.json({ error: "Invalid link" }, { status: 400 });
  db.prepare("UPDATE users SET notify_matches = 0 WHERE id = ?").run(userId);
  return NextResponse.json({ ok: true });
}
