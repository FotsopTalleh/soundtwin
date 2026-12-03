import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { listMatches } from "@/lib/matches";

export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json({ matches: listMatches(user.id) });
}
