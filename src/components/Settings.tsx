"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Backdrop } from "./Backdrop";
import { TopBar } from "./TopBar";
import { NotificationBell } from "./NotificationBell";
import type { SessionUser } from "@/lib/auth";

export function Settings({ user, emailOn }: { user: SessionUser; emailOn: boolean }) {
  const router = useRouter();
  const [notify, setNotify] = useState(user.notify_matches);
  const [resend, setResend] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [delError, setDelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function toggleNotify() {
    const next = !notify;
    setNotify(next);
    const r = await fetch("/api/account", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notifyMatches: next }) });
    if (!r.ok) setNotify(!next);
  }

  async function resendEmail() {
    const r = await fetch("/api/auth/resend", { method: "POST" });
    const d = await r.json().catch(() => ({}));
    setResend(r.ok ? (d.alreadyVerified ? "Already confirmed." : `Sent to ${user.email}. Check your spam folder too.`) : d.error ?? "Couldn't send");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  async function deleteAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setDelError(null);
    const password = new FormData(e.currentTarget).get("password");
    const r = await fetch("/api/account", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    setBusy(false);
    if (!r.ok) return setDelError((await r.json().catch(() => ({}))).error ?? "Couldn't delete");
    router.push("/");
    router.refresh();
  }

  return (
    <main className="relative flex min-h-dvh flex-col">
      <Backdrop variant="violet" />
      <TopBar back="/matches" right={<NotificationBell />} />
      <section className="relative z-10 mx-auto w-full max-w-md flex-1 px-5 pt-4 pb-12">
        <h1 className="text-display fade-up text-2xl text-violet-soft">Settings</h1>

        <div className="mt-6 flex flex-col gap-3">
          <Card>
            <p className="label">Email</p>
            <p className="break-all">{user.email}</p>
            {!emailOn ? null : user.verified ? (
              <p className="mt-2 text-sm text-lime">✓ Confirmed</p>
            ) : (
              <>
                <p className="mt-2 text-sm text-coral">Not confirmed yet. You won&apos;t be matched until you confirm.</p>
                <button className="btn btn-ghost mt-3 w-full text-sm" onClick={resendEmail}>Resend confirmation email</button>
                {resend && <p className="mt-2 text-xs text-muted">{resend}</p>}
              </>
            )}
          </Card>

          {!emailOn && (
            <Card>
              <p className="font-semibold">Notifications</p>
              <p className="mt-1 text-sm text-muted">
                You&apos;ll get notified here in the app (the bell at the top) when we find your twin, when they confirm, and when they message you. Email notifications are coming soon.
              </p>
            </Card>
          )}
          {emailOn && <Card>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold">Match emails</p>
                <p className="text-sm text-muted">Email me when we find a possible twin, and when they confirm.</p>
              </div>
              <button role="switch" aria-checked={notify} aria-label="Match emails" onClick={toggleNotify}
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${notify ? "bg-lime" : "bg-white/20"}`}>
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${notify ? "left-6 bg-black" : "left-1"}`} />
              </button>
            </div>
          </Card>}

          <Link href="/onboarding" className="btn btn-ghost">Edit my details</Link>
          <button className="btn btn-ghost" onClick={logout}>Log out</button>

          <Card>
            {!confirmDelete ? (
              <button className="w-full text-left text-sm text-coral" onClick={() => setConfirmDelete(true)}>Delete my account…</button>
            ) : (
              <form method="post" onSubmit={deleteAccount} className="flex flex-col gap-3">
                <p className="text-sm">This permanently deletes your profile, matches and messages. It can&apos;t be undone.</p>
                <input name="password" type="password" required className="field" placeholder="Your password" autoComplete="current-password" />
                {delError && <p className="text-sm text-coral">{delError}</p>}
                <div className="flex gap-2">
                  <button type="button" className="btn btn-ghost flex-1" onClick={() => setConfirmDelete(false)}>Cancel</button>
                  <button className="btn flex-1 bg-coral text-black" disabled={busy}>{busy ? "Deleting…" : "Delete forever"}</button>
                </div>
              </form>
            )}
          </Card>
        </div>
      </section>
    </main>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="rounded-3xl border border-line bg-[#181818]/80 p-5 backdrop-blur-md">{children}</div>;
}
