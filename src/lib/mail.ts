import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { db } from "./db";
import { emailEnabled, IS_PROD, smtpConfigured } from "./env";
import { pruneRateLimits } from "./ratelimit";
import { pruneTokens } from "./tokens";

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
};

/**
 * Emails go into an outbox table first, then a background worker sends them with retries.
 * A slow or failing SMTP server never blocks a request or loses a message.
 */
export function enqueueEmail(email: OutgoingEmail) {
  if (!emailEnabled()) return; // email not set up yet: in-app notifications still work
  db.prepare(
    "INSERT INTO email_outbox (to_addr, subject, html, text, headers, next_attempt_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(email.to, email.subject, email.html, email.text, email.headers ? JSON.stringify(email.headers) : null, Date.now());
  setImmediate(() => void processOutbox());
}

type GlobalMail = typeof globalThis & {
  __mailer?: Transporter;
  __mailWorker?: NodeJS.Timeout;
  __mailBusy?: boolean;
  __mailPending?: boolean;
};
const g = globalThis as GlobalMail;

function transporter(): Transporter | null {
  if (!smtpConfigured()) return null;
  if (!g.__mailer) {
    const port = Number(process.env.SMTP_PORT ?? 587);
    g.__mailer = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      pool: true,
      maxConnections: 3,
      connectionTimeout: 15_000,
      socketTimeout: 30_000,
    });
  }
  return g.__mailer;
}

const MAX_ATTEMPTS = 6;
const BACKOFF_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3600_000, 6 * 3600_000];

type OutboxRow = { id: number; to_addr: string; subject: string; html: string; text: string; headers: string | null; attempts: number };

export async function processOutbox(): Promise<void> {
  if (g.__mailBusy) {
    g.__mailPending = true; // picked up as soon as the current batch finishes
    return;
  }
  g.__mailBusy = true;
  try {
    do {
      g.__mailPending = false;
      await sendDueBatch();
    } while (g.__mailPending);
  } catch (err) {
    console.error("[mail] outbox processing error", err);
  } finally {
    g.__mailBusy = false;
  }
}

async function sendDueBatch(): Promise<void> {
  const due = db
    .prepare("SELECT * FROM email_outbox WHERE status = 'queued' AND next_attempt_at <= ? ORDER BY id LIMIT 25")
    .all(Date.now()) as OutboxRow[];
  if (!due.length) return;

  const t = transporter();
  const from = process.env.MAIL_FROM ?? "Soundtwin <no-reply@localhost>";
  for (const m of due) {
    try {
      if (!t) {
        if (IS_PROD) throw new Error("SMTP is not configured (set SMTP_HOST, SMTP_USER, SMTP_PASS, MAIL_FROM)");
        // Development: print the email so links can be clicked from the terminal.
        console.log(`\n📧 [dev email] To: ${m.to_addr}\n   Subject: ${m.subject}\n${m.text.replace(/^/gm, "   ")}\n`);
      } else {
        await t.sendMail({
          from,
          to: m.to_addr,
          subject: m.subject,
          html: m.html,
          text: m.text,
          headers: m.headers ? JSON.parse(m.headers) : undefined,
        });
      }
      db.prepare("UPDATE email_outbox SET status = 'sent', sent_at = datetime('now'), attempts = attempts + 1 WHERE id = ?").run(m.id);
    } catch (err) {
      const attempts = m.attempts + 1;
      const failed = attempts >= MAX_ATTEMPTS;
      const msg = err instanceof Error ? err.message : String(err);
      db.prepare("UPDATE email_outbox SET attempts = ?, status = ?, next_attempt_at = ?, last_error = ? WHERE id = ?").run(
        attempts,
        failed ? "failed" : "queued",
        Date.now() + (BACKOFF_MS[attempts - 1] ?? BACKOFF_MS.at(-1)!),
        msg.slice(0, 500),
        m.id,
      );
      console.error(`[mail] send to ${m.to_addr} failed (attempt ${attempts}/${MAX_ATTEMPTS}): ${msg}`);
    }
  }
  if (due.length === 25) g.__mailPending = true; // more waiting
}

/** Started once on server boot from instrumentation.ts. */
export function startBackgroundWorker() {
  if (g.__mailWorker) return;
  if (IS_PROD && !smtpConfigured()) {
    console.warn("[mail] SMTP_HOST is not set: emails are off, email verification is skipped, in-app notifications only.");
  }
  let ticks = 0;
  g.__mailWorker = setInterval(() => {
    void processOutbox();
    if (++ticks % 120 === 0) {
      // About once an hour: housekeeping.
      try {
        pruneRateLimits();
        pruneTokens();
        db.prepare("DELETE FROM email_outbox WHERE status = 'sent' AND sent_at < datetime('now', '-30 days')").run();
      } catch (err) {
        console.error("[worker] cleanup failed", err);
      }
    }
  }, 30_000);
  g.__mailWorker.unref();
  void processOutbox();
}

export function outboxStats() {
  return db
    .prepare("SELECT status, COUNT(*) AS n FROM email_outbox GROUP BY status")
    .all() as Array<{ status: string; n: number }>;
}
