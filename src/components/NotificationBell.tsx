"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type Item = { id: number; type: string; title: string; body: string; link: string | null; read: boolean; created_at: string };

const ICON: Record<string, string> = { match_found: "✦", match_confirmed: "♥", chat_open: "💬", message: "💬" };

function ago(sqliteUtc: string) {
  const s = Math.max(0, (Date.now() - new Date(sqliteUtc.replace(" ", "T") + "Z").getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

/** Bell with unread badge. Polls every 15 s and refreshes when the tab regains focus. */
export function NotificationBell() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const lastUnread = useRef(0);

  const apply = useCallback(
    (d: { items: Item[]; unread: number }) => {
      setItems(d.items);
      setUnread(d.unread);
      // New activity: refresh the page's server data (e.g. a new match card) too.
      if (d.unread > lastUnread.current) router.refresh();
      lastUnread.current = d.unread;
    },
    [router],
  );

  const load = useCallback(async () => {
    const r = await fetch("/api/notifications", { cache: "no-store" }).catch(() => null);
    if (r?.ok) apply(await r.json());
  }, [apply]);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  async function markRead(ids: number[] | "all") {
    const r = await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) });
    if (r.ok) apply(await r.json());
  }

  async function openItem(n: Item) {
    if (!n.read) await markRead([n.id]);
    setOpen(false);
    if (n.link) router.push(n.link);
  }

  return (
    <div ref={box} className="relative">
      <button
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/15"
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 01-3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-coral px-1 text-[11px] font-bold text-black ring-2 ring-bg">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fade-up fixed inset-x-4 top-[4.5rem] z-40 overflow-hidden sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-[22rem] rounded-3xl border border-line bg-[#1b1b1b]/95 shadow-2xl backdrop-blur-xl" style={{ animationDuration: "0.25s" }}>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-display text-sm">Notifications</p>
            {unread > 0 && (
              <button onClick={() => markRead("all")} className="text-xs text-muted underline hover:text-white">Mark all read</button>
            )}
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">Nothing yet. We&apos;ll let you know here when we find your twin.</li>}
            {items.map((n) => (
              <li key={n.id}>
                <button onClick={() => openItem(n)} className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-white/5 ${n.read ? "opacity-60" : ""}`}>
                  <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm ${n.type === "match_found" ? "bg-lime/15 text-lime" : "bg-violet/20 text-violet-soft"}`} aria-hidden>
                    {ICON[n.type] ?? "•"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold">{n.title}</span>
                      <span className="shrink-0 text-[11px] text-muted">{ago(n.created_at)}</span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-white/70">{n.body}</span>
                  </span>
                  {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-coral" aria-label="unread" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
