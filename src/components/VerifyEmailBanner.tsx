"use client";
import { useState } from "react";

/** Shown until the email is confirmed: unverified accounts aren't matched and get no notifications. */
export function VerifyEmailBanner({ email, compact = false }: { email: string; compact?: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function resend() {
    setBusy(true);
    const r = await fetch("/api/auth/resend", { method: "POST" });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    setMsg(r.ok ? (d.alreadyVerified ? "Already confirmed. Refresh the page." : "Sent. Check your inbox and spam folder.") : d.error ?? "Couldn't send");
  }

  return (
    <div role="alert" className="fade-up rounded-2xl border border-coral/50 bg-coral/10 p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold text-coral">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <path d="M4 6h16v12H4z" /><path d="M4 7l8 6 8-6" />
        </svg>
        Confirm your email
      </p>
      {!compact && (
        <p className="mt-1.5 text-white/80">
          We sent a link to <b className="text-white">{email}</b>. Until you click it, you <b className="text-white">won&apos;t be matched</b> and you{" "}
          <b className="text-white">won&apos;t get an email</b> when we find your twin.
        </p>
      )}
      {compact && <p className="mt-1 text-white/80">Click the link sent to <b className="text-white">{email}</b>, or you won&apos;t be matched or notified.</p>}
      <button onClick={resend} disabled={busy} className="mt-2 text-sm font-semibold text-white underline disabled:opacity-50">
        {busy ? "Sending…" : "Resend the email"}
      </button>
      {msg && <p className="mt-1.5 text-xs text-muted">{msg}</p>}
    </div>
  );
}
