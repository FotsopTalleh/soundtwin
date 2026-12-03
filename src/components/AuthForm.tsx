"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Backdrop } from "./Backdrop";
import { TopBar } from "./TopBar";

export function AuthForm({ mode }: { mode: "signup" | "login" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const f = new FormData(e.currentTarget);
    const body =
      mode === "signup"
        ? { email: f.get("email"), password: f.get("password"), displayName: f.get("displayName"), confirm18: f.get("confirm18") === "on" }
        : { email: f.get("email"), password: f.get("password") };
    const res = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Something went wrong");
    router.push(mode === "signup" ? "/onboarding" : data.next ?? "/matches");
    router.refresh();
  }

  return (
    <main className="relative flex min-h-dvh flex-col">
      <Backdrop variant={mode === "signup" ? "violet" : "lime"} />
      <TopBar back="/" />
      <section className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-12">
        <h1 className="text-display fade-up text-3xl" style={{ color: mode === "signup" ? "var(--violet-soft)" : "var(--lime)" }}>
          {mode === "signup" ? "Let's find your twin" : "Welcome back"}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {mode === "signup" ? "First, an account. We'll email you a link to confirm it. Your twin only sees your name once you both say yes." : "Pick up where you left off."}
        </p>

        <form method="post" onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
          {mode === "signup" && (
            <div>
              <label className="label" htmlFor="displayName">Display name</label>
              <input id="displayName" name="displayName" className="field" required minLength={2} maxLength={40} placeholder="What should your twin call you?" />
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" className="field" required autoComplete="email" placeholder="you@example.com" />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" className="field" required minLength={mode === "signup" ? 8 : 1}
              autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder={mode === "signup" ? "At least 8 characters" : ""} />
          </div>
          {mode === "signup" && (
            <label className="flex items-start gap-3 text-sm text-muted">
              <input type="checkbox" name="confirm18" required className="mt-1 h-4 w-4 accent-[var(--violet)]" />
              I&apos;m 18 or older and I agree to be matched with people who share my music taste.
            </label>
          )}
          {mode === "login" && (
            <Link href="/forgot-password" className="-mt-2 self-end text-xs text-muted underline hover:text-white">Forgot password?</Link>
          )}
          {error && <p role="alert" className="rounded-xl bg-coral/15 px-4 py-3 text-sm text-coral">{error}</p>}
          <button className="btn btn-primary mt-2" disabled={busy}>
            {busy ? "One sec…" : mode === "signup" ? "Create account" : "Log in"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">
          {mode === "signup" ? (
            <>Already have an account? <Link className="text-white underline" href="/login">Log in</Link></>
          ) : (
            <>New here? <Link className="text-white underline" href="/signup">Create an account</Link></>
          )}
        </p>
      </section>
    </main>
  );
}
