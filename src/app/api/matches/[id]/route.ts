import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getMatch, setStatus } from "@/lib/matches";
import { enforce } from "@/lib/ratelimit";
import { readJson } from "@/lib/request";
import { sendMatchConfirmedEmail } from "@/lib/emails";

const Body = z.object({
  action: z.enum(["accept", "decline", "report"]),
  reason: z.string().trim().max(500).optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const limited = enforce(["matchActionPerUser", user.id]);
  if (limited) return limited;
  const id = Number((await params).id);
  const parsed = Body.safeParse(await readJson(req));
  const before = Number.isInteger(id) ? getMatch(user.id, id) : null;
  if (!parsed.success || !before) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { action, reason } = parsed.data;
  if (action === "report") {
    db.prepare("INSERT INTO reports (match_id, reporter_id, reason) VALUES (?, ?, ?)").run(id, user.id, reason || "unspecified");
    setStatus(user.id, id, "declined"); // reporting also blocks
  } else {
    setStatus(user.id, id, action === "accept" ? "accepted" : "declined");
  }
  const after = getMatch(user.id, id);
  // Notify on the transition only, so repeat clicks don't send repeat emails.
  if (action === "accept" && before.myStatus !== "accepted" && after) {
    if (after.mutual) {
      await sendMatchConfirmedEmail(after.other.id, id, true);
      await sendMatchConfirmedEmail(user.id, id, true);
    } else if (after.theirStatus === "pending") {
      await sendMatchConfirmedEmail(after.other.id, id, false);
    }
  }
  return NextResponse.json({ match: after });
}
