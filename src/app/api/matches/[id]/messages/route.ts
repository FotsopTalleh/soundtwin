import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getMatch } from "@/lib/matches";
import { enforce } from "@/lib/ratelimit";
import { readJson } from "@/lib/request";
import { markChatRead, notifyMessage } from "@/lib/notifications";

async function authorize(params: Promise<{ id: string }>) {
  const user = await getUser();
  if (!user) return { error: NextResponse.json({ error: "Not signed in" }, { status: 401 }) };
  const id = Number((await params).id);
  const match = Number.isInteger(id) ? getMatch(user.id, id) : null;
  // Chat only opens once both people have accepted, and closes if either declines.
  if (!match || !match.mutual) return { error: NextResponse.json({ error: "Chat not available" }, { status: 403 }) };
  return { user, id, otherId: match.other.id };
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(params);
  if ("error" in auth) return auth.error;
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  markChatRead(auth.user.id, auth.id); // the chat is open, so its message notifications are seen
  const rows = db
    .prepare("SELECT id, sender_id, body, created_at FROM messages WHERE match_id = ? AND id > ? ORDER BY id LIMIT 200")
    .all(auth.id, after) as Array<{ id: number; sender_id: number; body: string; created_at: string }>;
  return NextResponse.json({
    messages: rows.map((r) => ({ id: r.id, body: r.body, created_at: r.created_at, mine: r.sender_id === auth.user.id })),
  });
}

const Body = z.object({ body: z.string().trim().min(1).max(2000) });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(params);
  if ("error" in auth) return auth.error;
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return NextResponse.json({ error: "Message can't be empty" }, { status: 400 });
  const limited = enforce(["messageBurstPerUser", auth.user.id], ["messageDailyPerUser", auth.user.id]);
  if (limited) return limited;

  const res = db
    .prepare("INSERT INTO messages (match_id, sender_id, body) VALUES (?, ?, ?)")
    .run(auth.id, auth.user.id, parsed.data.body);
  notifyMessage(auth.otherId, auth.id, `${auth.user.display_name}: ${parsed.data.body}`);
  return NextResponse.json({ id: Number(res.lastInsertRowid) });
}
