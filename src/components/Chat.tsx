"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Backdrop } from "./Backdrop";
import { TopBar } from "./TopBar";
import { TwinAvatar } from "./Logo";
import { NotificationBell } from "./NotificationBell";
import type { MatchView } from "@/lib/matches";

type Msg = { id: number; body: string; created_at: string; mine: boolean };

export function Chat({ match }: { match: MatchView }) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const lastId = useRef(0);
  const bottom = useRef<HTMLDivElement>(null);

  const poll = useCallback(async () => {
    const r = await fetch(`/api/matches/${match.id}/messages?after=${lastId.current}`);
    if (r.status === 403) return router.push("/matches"); // they unmatched
    if (!r.ok) return;
    const { messages: fresh } = (await r.json()) as { messages: Msg[] };
    if (fresh.length) {
      lastId.current = fresh[fresh.length - 1].id;
      setMessages((m) => [...m, ...fresh.filter((x) => !m.some((y) => y.id === x.id))]);
    }
  }, [match.id, router]);

  // Polling keeps the stack simple. Swap for WebSockets or Supabase Realtime when scaling.
  useEffect(() => {
    poll();
    const t = setInterval(poll, 2500);
    return () => clearInterval(t);
  }, [poll]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    setError(null);
    const r = await fetch(`/api/matches/${match.id}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
    if (!r.ok) {
      setDraft(body);
      return setError((await r.json().catch(() => ({}))).error ?? "Couldn't send");
    }
    poll();
  }

  async function leave(action: "decline" | "report") {
    const reason = action === "report" ? "Reported from chat" : undefined;
    await fetch(`/api/matches/${match.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, reason }) });
    router.push("/matches");
    router.refresh();
  }

  const b = match.breakdown;
  return (
    <main className="relative flex h-dvh flex-col">
      <Backdrop variant="lime" />
      <TopBar
        back="/matches"
        right={
          <>
          <NotificationBell />
          <div className="relative">
            <button aria-label="Options" onClick={() => setMenu(!menu)} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/15">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
            </button>
            {menu && (
              <div className="absolute right-0 mt-2 w-44 overflow-hidden rounded-2xl border border-line bg-[#1d1d1d] text-sm shadow-xl">
                <button className="block w-full px-4 py-3 text-left hover:bg-white/5" onClick={() => leave("decline")}>Unmatch</button>
                <button className="block w-full px-4 py-3 text-left text-coral hover:bg-white/5" onClick={() => leave("report")}>Report &amp; block</button>
              </div>
            )}
          </div>
          </>
        }
      />

      <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto px-5 pb-4">
          <div className="flex flex-col items-center pt-4 pb-6 text-center">
            <TwinAvatar size={84} />
            <h1 className="text-display mt-4 text-xl text-lime">{match.other.displayName}</h1>
            <p className="text-xs text-muted">{match.other.city}, {match.other.country} · {match.other.starSign} · {match.score}% match</p>
            {b.sharedArtists.length > 0 && (
              <p className="mt-4 max-w-xs text-sm text-lime/80">
                You two both love <b className="text-lime">{b.sharedArtists.slice(0, 3).join(", ")}</b>. Parallel lives.
              </p>
            )}
          </div>

          <ul className="flex flex-col gap-2">
            {messages.map((m) => (
              <li key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
                <p className={`max-w-[78%] rounded-3xl px-4 py-2.5 text-[15px] leading-snug whitespace-pre-wrap break-words ${m.mine ? "rounded-br-md bg-white text-black" : "rounded-bl-md border border-line bg-[#232323]/90"}`}>
                  {m.body}
                </p>
              </li>
            ))}
          </ul>
          {!messages.length && <p className="text-center text-sm text-muted">No messages yet. Start with the song you both have on repeat.</p>}
          <div ref={bottom} />
        </div>

        <form method="post" onSubmit={send} className="flex items-end gap-2 border-t border-line bg-bg/80 px-4 pt-3 pb-5 backdrop-blur">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={1} maxLength={2000} placeholder="Message your twin…"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(e); } }}
            className="field max-h-32 resize-none !rounded-3xl" aria-label="Message" />
          <button className="btn btn-primary h-12 w-12 !p-0" aria-label="Send" disabled={!draft.trim()}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
        </form>
        {error && <p className="px-5 pb-3 text-xs text-coral">{error}</p>}
      </div>
    </main>
  );
}
