import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { smtpConfigured } from "@/lib/env";
import { outboxStats } from "@/lib/mail";

export const dynamic = "force-dynamic";

/** Used by Docker/hosting health checks. Returns 503 if the database is unreachable. */
export async function GET() {
  try {
    db.prepare("SELECT 1").get();
    const failed = outboxStats().find((s) => s.status === "failed")?.n ?? 0;
    return NextResponse.json({ ok: true, db: "ok", smtp: smtpConfigured() ? "configured" : "missing", failedEmails: failed });
  } catch {
    return NextResponse.json({ ok: false, db: "error" }, { status: 503 });
  }
}
