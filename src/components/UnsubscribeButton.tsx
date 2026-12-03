"use client";
import Link from "next/link";
import { useState } from "react";

export function UnsubscribeButton({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  async function go() {
    setState("busy");
    const r = await fetch(`/api/unsubscribe?token=${encodeURIComponent(token)}`, { method: "POST" });
    setState(r.ok ? "done" : "error");
  }
  if (state === "done") {
    return (
      <>
        <p className="rounded-xl bg-lime/15 px-4 py-3 text-center text-sm text-lime">Done. Match emails are off.</p>
        <Link href="/settings" className="btn btn-ghost w-full">Settings</Link>
      </>
    );
  }
  return (
    <>
      {state === "error" && <p className="rounded-xl bg-coral/15 px-4 py-3 text-sm text-coral">Something went wrong. Try again or use Settings.</p>}
      <button className="btn btn-primary w-full" onClick={go} disabled={state === "busy"}>
        {state === "busy" ? "One sec…" : "Turn off match emails"}
      </button>
    </>
  );
}
