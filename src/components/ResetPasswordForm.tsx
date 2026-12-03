"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Backdrop } from "./Backdrop";
import { TopBar } from "./TopBar";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password"));
    if (password !== String(f.get("confirm"))) return setError("Passwords don't match");
    setBusy(true);
    setError(null);
    const r = await fetch("/api/auth/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) });
    const data = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setError(data.error ?? "Something went wrong");
    router.push("/matches");
    router.refresh();
  }

  return (
    <main className="relative flex min-h-dvh flex-col">
      <Backdrop variant="violet" />
      <TopBar back="/login" />
      <section className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-12">
        <h1 className="text-display fade-up text-3xl text-violet-soft">Choose a new password</h1>
        {!token ? (
          <>
            <p className="mt-3 text-sm text-muted">This page needs the link from your reset email.</p>
            <Link href="/forgot-password" className="btn btn-primary mt-8">Request a reset link</Link>
          </>
        ) : (
          <form method="post" onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
            <div>
              <label className="label" htmlFor="password">New password</label>
              <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="field" placeholder="At least 8 characters" />
            </div>
            <div>
              <label className="label" htmlFor="confirm">Repeat it</label>
              <input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" className="field" />
            </div>
            {error && (
              <p role="alert" className="rounded-xl bg-coral/15 px-4 py-3 text-sm text-coral">
                {error} {error.includes("expired") && <Link href="/forgot-password" className="underline">Get a new link</Link>}
              </p>
            )}
            <button className="btn btn-primary mt-2" disabled={busy}>{busy ? "Saving…" : "Save and log in"}</button>
            <p className="text-center text-xs text-muted">This signs you out everywhere else.</p>
          </form>
        )}
      </section>
    </main>
  );
}
