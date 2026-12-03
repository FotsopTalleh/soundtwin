import "server-only";
import { db } from "./db";
import { distanceKm, sameCountry } from "./geo";
import { norm } from "./normalize";
import { MATCH_THRESHOLD, MAX_ARTISTS } from "./constants";
import { emailVerificationRequired } from "./env";

export type ProfileRow = {
  user_id: number;
  city: string;
  country: string;
  lat: number | null;
  lon: number | null;
  wrapped_age: number | null;
  actual_age: number | null;
  star_sign: string;
  joined_month: string | null;
  top_artists: string; // JSON
};

export type ClaimRow = {
  user_id: number;
  twin_city: string;
  twin_country: string;
  twin_lat: number | null;
  twin_lon: number | null;
  twin_age: number | null;
  twin_sign: string;
  twin_listens: string | null;
  twin_joined: string | null;
  artist_from: string | null;
  artist_to: string | null;
  shared_count: number | null;
  song: string | null;
  song_artist: string | null;
  play_count: number | null;
  fingerprint: string | null;
};

export type Breakdown = {
  sign: number; // /10
  location: number; // /10
  connection: number; // /35
  artists: number; // /25
  age: number; // /10
  joined: number; // /10
  sharedArtists: string[];
  distanceKm: number | null;
  fingerprintMatch: boolean;
};

const LOCATION_RADIUS_KM = 250;

/** Does `claim` (what someone was told about their twin) describe `profile`? Hard checks only. */
function locationFit(claim: ClaimRow, p: ProfileRow): { ok: boolean; points: number; km: number | null } {
  if (!sameCountry(claim.twin_country, p.country)) return { ok: false, points: 0, km: null };
  if (claim.twin_lat != null && claim.twin_lon != null && p.lat != null && p.lon != null) {
    const km = distanceKm(claim.twin_lat, claim.twin_lon, p.lat, p.lon);
    if (km > LOCATION_RADIUS_KM) return { ok: false, points: 0, km };
    return { ok: true, points: 10 * (1 - km / LOCATION_RADIUS_KM / 2), km }; // 10 at 0 km, 5 at the edge
  }
  // No coordinates: same country is required, same city name earns full points.
  return { ok: true, points: norm(claim.twin_city) === norm(p.city) ? 10 : 4, km: null };
}

function ageFit(claim: ClaimRow, p: ProfileRow): number {
  if (claim.twin_age == null) return 0;
  // The card shows the Wrapped listening age, so compare against that first.
  if (p.wrapped_age != null) {
    const d = Math.abs(claim.twin_age - p.wrapped_age);
    if (d === 0) return 10;
    if (d === 1) return 6;
  }
  if (p.actual_age != null) {
    const d = Math.abs(claim.twin_age - p.actual_age);
    if (d === 0) return 6;
    if (d === 1) return 3;
  }
  return 0;
}

function joinedFit(claim: ClaimRow, p: ProfileRow): number {
  if (!claim.twin_joined || !p.joined_month) return 0;
  if (claim.twin_joined === p.joined_month) return 10;
  const [y1, m1] = claim.twin_joined.split("-").map(Number);
  const [y2, m2] = p.joined_month.split("-").map(Number);
  const months = Math.abs(y1 * 12 + m1 - (y2 * 12 + m2));
  if (months <= 1) return 6;
  if (y1 === y2) return 3;
  return 0;
}

/** Both twins upload the same connection card, so compare the two claims directly. */
function connectionFit(a: ClaimRow, b: ClaimRow): { points: number; exact: boolean } {
  if (a.fingerprint && a.fingerprint === b.fingerprint) return { points: 35, exact: true };
  let pts = 0;
  if (a.song && norm(a.song) === norm(b.song)) pts += 12;
  const pairA = new Set([norm(a.artist_from), norm(a.artist_to)].filter(Boolean));
  for (const x of [norm(b.artist_from), norm(b.artist_to)]) if (x && pairA.has(x)) pts += 6;
  if (a.shared_count != null && b.shared_count != null && Math.abs(a.shared_count - b.shared_count) <= 1) pts += 5;
  if (a.play_count != null && b.play_count != null && Math.abs(a.play_count - b.play_count) <= 1) pts += 4;
  return { points: Math.min(pts, 33), exact: false };
}

/**
 * Overlap of the two users' self-entered top artists. The more artists each listed,
 * the more the overlap is worth, so entering 20 beats entering 5.
 */
function artistFit(pa: ProfileRow, pb: ProfileRow, ca: ClaimRow | null, cb: ClaimRow | null) {
  const la: string[] = JSON.parse(pa.top_artists);
  const lb: string[] = JSON.parse(pb.top_artists);
  const nb = new Map(lb.map((x) => [norm(x), x]));
  const shared = la.filter((x) => nb.has(norm(x)));
  const n = Math.min(la.length, lb.length);
  if (!n) return { points: 0, shared };
  const ratio = shared.length / n;
  const confidence = 0.6 + 0.4 * (n / MAX_ARTISTS);
  let pts = 22 * ratio * confidence;
  // Bonus: the two "hop" artists from the connection card appear in both lists.
  const hop = [ca?.artist_from, ca?.artist_to, cb?.artist_from, cb?.artist_to].map(norm).filter(Boolean);
  const sharedNorm = new Set(shared.map(norm));
  if (hop.some((h) => sharedNorm.has(h))) pts += 3;
  return { points: Math.min(pts, 25), shared };
}

export function scorePair(
  pa: ProfileRow,
  ca: ClaimRow | null,
  pb: ProfileRow,
  cb: ClaimRow | null,
): { score: number; breakdown: Breakdown } | null {
  // Hard filters, checked in each direction where that user has uploaded a twin card.
  const directions: Array<[ClaimRow, ProfileRow]> = [];
  if (ca) directions.push([ca, pb]);
  if (cb) directions.push([cb, pa]);
  if (!directions.length) return null;

  let locPts = 0;
  let agePts = 0;
  let joinPts = 0;
  let km: number | null = null;
  for (const [claim, prof] of directions) {
    if (claim.twin_sign !== prof.star_sign) return null;
    const loc = locationFit(claim, prof);
    if (!loc.ok) return null;
    locPts += loc.points;
    km = km == null ? loc.km : loc.km == null ? km : Math.max(km, loc.km);
    agePts += ageFit(claim, prof);
    joinPts += joinedFit(claim, prof);
  }
  const d = directions.length;
  const conn = ca && cb ? connectionFit(ca, cb) : { points: 0, exact: false };
  const art = artistFit(pa, pb, ca, cb);

  const breakdown: Breakdown = {
    sign: 10,
    location: Math.round(locPts / d),
    connection: conn.points,
    artists: Math.round(art.points),
    age: Math.round(agePts / d),
    joined: Math.round(joinPts / d),
    sharedArtists: art.shared,
    distanceKm: km == null ? null : Math.round(km),
    fingerprintMatch: conn.exact,
  };
  const score =
    breakdown.sign + breakdown.location + breakdown.connection + breakdown.artists + breakdown.age + breakdown.joined;
  return { score: Math.min(100, score), breakdown };
}

export type NewMatch = { matchId: number; a: number; b: number; score: number; breakdown: Breakdown };

/**
 * Score one user against everyone else and save candidates above the threshold.
 * Only verified accounts are matched. Returns the newly created matches (callers send notifications).
 */
export function runMatchingFor(userId: number): { found: number; created: NewMatch[] } {
  const mustVerify = emailVerificationRequired();
  if (mustVerify && !db.prepare("SELECT 1 FROM users WHERE id = ? AND email_verified_at IS NOT NULL").get(userId)) {
    return { found: 0, created: [] };
  }
  const me = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId) as ProfileRow | undefined;
  const myClaim = db.prepare("SELECT * FROM twin_claims WHERE user_id = ?").get(userId) as ClaimRow | undefined;
  if (!me || !myClaim) return { found: 0, created: [] };

  // Cheap pre-filter: they must have my twin's sign. The full checks run in scorePair.
  const others = db
    .prepare(
      `SELECT p.*, c.user_id AS c_user_id FROM profiles p
       JOIN users u ON u.id = p.user_id AND (u.email_verified_at IS NOT NULL OR ? = 0)
       LEFT JOIN twin_claims c ON c.user_id = p.user_id
       WHERE p.user_id != ? AND p.star_sign = ?`,
    )
    .all(mustVerify ? 1 : 0, userId, myClaim.twin_sign) as Array<ProfileRow & { c_user_id: number | null }>;

  const getClaim = db.prepare("SELECT * FROM twin_claims WHERE user_id = ?");
  const existing = db.prepare("SELECT id, a_status, b_status FROM matches WHERE user_a = ? AND user_b = ?");
  const insert = db.prepare("INSERT INTO matches (user_a, user_b, score, breakdown) VALUES (?, ?, ?, ?)");
  const update = db.prepare("UPDATE matches SET score = ?, breakdown = ? WHERE id = ?");
  const remove = db.prepare("DELETE FROM matches WHERE id = ? AND a_status != 'accepted' AND b_status != 'accepted'");

  let found = 0;
  const created: NewMatch[] = [];
  for (const other of others) {
    const theirClaim = other.c_user_id ? (getClaim.get(other.user_id) as ClaimRow) : null;
    const result = scorePair(me, myClaim, other, theirClaim);
    const [a, b] = userId < other.user_id ? [userId, other.user_id] : [other.user_id, userId];
    const row = existing.get(a, b) as { id: number; a_status: string; b_status: string } | undefined;

    if (!result || result.score < MATCH_THRESHOLD) {
      if (row) remove.run(row.id); // details changed; drop stale suggestion unless already accepted
      continue;
    }
    found++;
    const bd = JSON.stringify(result.breakdown);
    if (row) update.run(result.score, bd, row.id);
    else {
      const res = insert.run(a, b, result.score, bd);
      created.push({ matchId: Number(res.lastInsertRowid), a, b, score: result.score, breakdown: result.breakdown });
    }
  }
  return { found, created };
}
