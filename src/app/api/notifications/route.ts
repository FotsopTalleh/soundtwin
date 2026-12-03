import { NextResponse } from "next/server";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { listNotifications, markRead } from "@/lib/notifications";
import { readJson } from "@/lib/request";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(listNotifications(user.id));
}

const Body = z.object({ ids: z.union([z.literal("all"), z.array(z.number().int()).max(100)]) });

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  markRead(user.id, parsed.data.ids);
  return NextResponse.json(listNotifications(user.id));
}
