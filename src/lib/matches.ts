import "server-only";
import { db } from "./db";
import type { Breakdown } from "./matching";

type MatchRow = {
  id: number;
  user_a: number;
  user_b: number;
  score: number;
  breakdown: string;
  a_status: string;
  b_status: string;
  created_at: string;
};

export type MatchView = {
  id: number;
  score: number;
  breakdown: Breakdown;
  myStatus: string;
  theirStatus: string;
  mutual: boolean;
  other: {
    id: number;
    displayName: string | null; // revealed only after both accept
    city: string;
    country: string;
    starSign: string;
  };
  lastMessage: { body: string; created_at: string; mine: boolean } | null;
};

function toView(m: MatchRow, me: number): MatchView {
  const iAmA = m.user_a === me;
  const otherId = iAmA ? m.user_b : m.user_a;
  const myStatus = iAmA ? m.a_status : m.b_status;
  const theirStatus = iAmA ? m.b_status : m.a_status;
  const mutual = myStatus === "accepted" && theirStatus === "accepted";
  const other = db
    .prepare(
      `SELECT u.display_name, p.city, p.country, p.star_sign FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = ?`,
    )
    .get(otherId) as { display_name: string; city: string; country: string; star_sign: string };
  const last = mutual
    ? (db
        .prepare("SELECT body, created_at, sender_id FROM messages WHERE match_id = ? ORDER BY id DESC LIMIT 1")
        .get(m.id) as { body: string; created_at: string; sender_id: number } | undefined)
    : undefined;
  return {
    id: m.id,
    score: m.score,
    breakdown: JSON.parse(m.breakdown),
    myStatus,
    theirStatus: mutual || theirStatus === "declined" ? theirStatus : "pending", // don't leak a one-sided "accepted"
    mutual,
    other: {
      id: otherId,
      displayName: mutual ? other.display_name : null,
      city: other.city,
      country: other.country,
      starSign: other.star_sign,
    },
    lastMessage: last ? { body: last.body, created_at: last.created_at, mine: last.sender_id === me } : null,
  };
}

export function listMatches(me: number): MatchView[] {
  const rows = db
    .prepare(
      `SELECT * FROM matches
       WHERE (user_a = ? AND a_status != 'declined' AND b_status != 'declined')
          OR (user_b = ? AND b_status != 'declined' AND a_status != 'declined')
       ORDER BY score DESC`,
    )
    .all(me, me) as MatchRow[];
  return rows.map((r) => toView(r, me));
}

export function getMatch(me: number, id: number): MatchView | null {
  const row = db.prepare("SELECT * FROM matches WHERE id = ? AND (user_a = ? OR user_b = ?)").get(id, me, me) as
    | MatchRow
    | undefined;
  return row ? toView(row, me) : null;
}

export function setStatus(me: number, id: number, status: "accepted" | "declined"): boolean {
  const res = db
    .prepare(
      `UPDATE matches SET
         a_status = CASE WHEN user_a = ? THEN ? ELSE a_status END,
         b_status = CASE WHEN user_b = ? THEN ? ELSE b_status END
       WHERE id = ? AND (user_a = ? OR user_b = ?)`,
    )
    .run(me, status, me, status, id, me, me);
  return Number(res.changes) > 0;
}
