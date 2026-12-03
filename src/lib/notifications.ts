import "server-only";
import { db } from "./db";

export type NotificationType = "match_found" | "match_confirmed" | "chat_open" | "message";

export type NotificationView = {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  created_at: string;
};

export function notify(
  userId: number,
  n: { type: NotificationType; title: string; body: string; link?: string; matchId?: number },
) {
  db.prepare("INSERT INTO notifications (user_id, type, title, body, link, match_id) VALUES (?, ?, ?, ?, ?, ?)").run(
    userId,
    n.type,
    n.title,
    n.body,
    n.link ?? null,
    n.matchId ?? null,
  );
}

/**
 * One "new messages" notification per chat until it's read, so an active conversation
 * doesn't flood the bell. Later messages just refresh the preview.
 */
export function notifyMessage(userId: number, matchId: number, preview: string) {
  const body = preview.length > 120 ? preview.slice(0, 117) + "…" : preview;
  const existing = db
    .prepare("SELECT id FROM notifications WHERE user_id = ? AND match_id = ? AND type = 'message' AND read_at IS NULL")
    .get(userId, matchId) as { id: number } | undefined;
  if (existing) {
    db.prepare("UPDATE notifications SET body = ?, created_at = datetime('now') WHERE id = ?").run(body, existing.id);
  } else {
    notify(userId, { type: "message", title: "New message from your twin", body, link: `/chat/${matchId}`, matchId });
  }
}

export function listNotifications(userId: number, limit = 30): { items: NotificationView[]; unread: number } {
  const rows = db
    .prepare("SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?")
    .all(userId, limit) as Array<Omit<NotificationView, "read"> & { read_at: string | null }>;
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL").get(userId) as { n: number };
  return { items: rows.map(({ read_at, ...r }) => ({ ...r, read: !!read_at })), unread: n };
}

export function markRead(userId: number, ids: number[] | "all") {
  if (ids === "all") {
    db.prepare("UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL").run(userId);
    return;
  }
  const stmt = db.prepare("UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND id = ? AND read_at IS NULL");
  for (const id of ids.slice(0, 100)) stmt.run(userId, id);
}

/** Opening a chat clears its message notifications. */
export function markChatRead(userId: number, matchId: number) {
  db.prepare("UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND match_id = ? AND type = 'message' AND read_at IS NULL").run(userId, matchId);
}
