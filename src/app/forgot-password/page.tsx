"use client";
import Link from "next/link";
import { useState } from "react";
import { Backdrop } from "@/components/Backdrop";
import { TopBar } from "@/components/TopBar";

export default function ForgotPasswordPage() {
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("busy");
    setError(null);
    const email = new FormData(e.currentTarget).get("email");
    const r = await fetch("/api/auth/forgot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    if (!r.ok) {
      setState("idle");
      return setError((await r.json().catch(() => ({}))).error ?? "Something went wrong");
    }
    setState("sent");
  }

  return (
    <main className="relative flex min-h-dvh flex-col">
      <Backdrop variant="lime" />
      <TopBar back="/login" />
      <section className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-12">
        <h1 className="text-display fade-up text-3xl text-lime">Forgot your password?</h1>
        {state === "sent" ? (
          <>
            <p className="mt-3 text-sm text-muted">If that email has an account, a reset link is on its way. It expires in 1 hour. Check your spam folder too.</p>
            <Link href="/login" className="btn btn-ghost mt-8">Back to log in</Link>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted">Enter your email and we&apos;ll send you a link to choose a new one.</p>
            <form method="post" onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
              <div>
                <label className="label" htmlFor="email">Email</label>
                <input id="email" name="email" type="email" required autoComplete="email" className="field" placeholder="you@example.com" />
              </div>
              {error && <p role="alert" className="rounded-xl bg-coral/15 px-4 py-3 text-sm text-coral">{error}</p>}
              <button className="btn btn-primary mt-2" disabled={state === "busy"}>{state === "busy" ? "Sending…" : "Send reset link"}</button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
