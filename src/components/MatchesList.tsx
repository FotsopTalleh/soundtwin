"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Backdrop } from "./Backdrop";
import { TopBar } from "./TopBar";
import { TwinAvatar } from "./Logo";
import { VerifyEmailBanner } from "./VerifyEmailBanner";
import { NotificationBell } from "./NotificationBell";
import type { MatchView } from "@/lib/matches";
import { STRONG_MATCH } from "@/lib/constants";

type Twin = { twin_city: string; twin_country: string; twin_sign: string };

export function MatchesList({ initial, me, verified, email, twin }: { initial: MatchView[]; me: string; verified: boolean; email: string; twin: Twin }) {
  const [matches, setMatches] = useState(initial);

  // Refresh every 15 s so a twin's acceptance shows up without reloading.
  useEffect(() => {
    const t = setInterval(async () => {
      const r = await fetch("/api/matches");
      if (r.ok) setMatches((await r.json()).matches);
    }, 15000);
    return () => clearInterval(t);
  }, []);

  async function act(id: number, action: "accept" | "decline") {
    const r = await fetch(`/api/matches/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    if (!r.ok) return;
    const { match } = await r.json();
    setMatches((ms) => (action === "decline" ? ms.filter((m) => m.id !== id) : ms.map((m) => (m.id === id ? match : m))));
  }


  return (
    <main className="relative flex min-h-dvh flex-col">
      <Backdrop variant={matches.length ? "rainbow" : "rings"} />
      <TopBar
        right={
          <>
          <NotificationBell />
          <Link href="/settings" aria-label="Settings" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/15">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" /></svg>
          </Link>
          </>
        }
      />
      <section className="relative z-10 mx-auto w-full max-w-md flex-1 px-5 pt-4 pb-10">
        {!verified && (
          <div className="mb-5"><VerifyEmailBanner email={email} /></div>
        )}
        <p className="text-xs text-muted">Hey {me}</p>
        <h1 className="text-display fade-up mt-1 text-2xl text-lime">
          {matches.length ? (matches.length === 1 ? "We think we found them" : `${matches.length} possible twins`) : "Your twin hasn't joined yet"}
        </h1>
        <p className="mt-2 text-sm text-muted">
          Looking for {/^[AEIOU]/.test(twin.twin_sign) ? "an" : "a"} {twin.twin_sign} near {twin.twin_city}, {twin.twin_country}.
          {!matches.length && (verified ? " We'll email you the moment someone who fits signs up. Share the app so they find it." : " Confirm your email above so we can start looking.")}
        </p>

        <ul className="mt-6 flex flex-col gap-4">
          {matches.map((m, i) => (
            <li key={m.id} className="fade-up rounded-3xl border border-line bg-[#181818]/80 p-5 backdrop-blur-md" style={{ animationDelay: `${i * 0.08}s` }}>
              <MatchCard m={m} onAct={act} />
            </li>
          ))}
        </ul>

        <div className="mt-8 flex justify-center">
          <Link href="/onboarding" className="btn btn-ghost text-sm">Edit my details</Link>
        </div>
      </section>
    </main>
  );
}

function MatchCard({ m, onAct }: { m: MatchView; onAct: (id: number, a: "accept" | "decline") => void }) {
  const b = m.breakdown;
  const strong = m.score >= STRONG_MATCH;
  const rows: Array<[string, number, number]> = [
    ["Connection card", b.connection, 35],
    ["Top artists", b.artists, 25],
    ["Location", b.location, 10],
    ["Star sign", b.sign, 10],
    ["Age", b.age, 10],
    ["Joined", b.joined, 10],
  ];
  return (
    <>
      <div className="flex items-center gap-4">
        <TwinAvatar size={64} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-display text-base">{m.other.displayName ?? "Your audio twin?"}</p>
          <p className="text-sm text-muted">{m.other.city}, {m.other.country} · {m.other.starSign}</p>
        </div>
        <div className="text-right">
          <p className="text-display text-2xl" style={{ color: strong ? "var(--lime)" : "var(--amber)" }}>{m.score}%</p>
          <p className="text-[10px] uppercase tracking-wider text-muted">{strong ? "Strong" : "Possible"}</p>
        </div>
      </div>

      {b.fingerprintMatch && (
        <p className="mt-4 rounded-xl bg-lime/12 px-3 py-2 text-xs font-medium text-lime">
          ✦ Your &ldquo;How you&apos;re connected&rdquo; cards match exactly
        </p>
      )}

      <details className="group mt-4">
        <summary className="cursor-pointer list-none text-xs text-muted hover:text-white">
          <span className="group-open:hidden">Why we think so ▾</span><span className="hidden group-open:inline">Hide details ▴</span>
        </summary>
        <div className="mt-3 flex flex-col gap-2">
          {rows.map(([label, v, max]) => (
            <div key={label} className="flex items-center gap-3 text-xs">
              <span className="w-28 text-muted">{label}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full" style={{ width: `${(v / max) * 100}%`, background: "linear-gradient(90deg,var(--violet),var(--cyan),var(--lime))" }} />
              </div>
              <span className="w-10 text-right tabular-nums">{v}/{max}</span>
            </div>
          ))}
          {b.sharedArtists.length > 0 && (
            <p className="mt-2 text-xs text-muted">
              You both listed: <span className="text-white">{b.sharedArtists.slice(0, 8).join(", ")}{b.sharedArtists.length > 8 ? ` +${b.sharedArtists.length - 8}` : ""}</span>
            </p>
          )}
        </div>
      </details>

      <div className="mt-5 flex gap-3">
        {m.mutual ? (
          <Link href={`/chat/${m.id}`} className="btn btn-primary flex-1">
            {m.lastMessage ? "Open chat" : "Say hi 👋"}
          </Link>
        ) : m.myStatus === "accepted" ? (
          <p className="flex-1 rounded-full bg-white/5 px-4 py-3 text-center text-sm text-muted">Waiting for them to confirm…</p>
        ) : (
          <>
            <button className="btn btn-ghost flex-1" onClick={() => onAct(m.id, "decline")}>Not them</button>
            <button className="btn btn-primary flex-1" onClick={() => onAct(m.id, "accept")}>That&apos;s my twin</button>
          </>
        )}
      </div>
    </>
  );
}
