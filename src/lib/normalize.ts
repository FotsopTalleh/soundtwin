import { createHash } from "node:crypto";

/**
 * Comparison key: lowercase, no accents, punctuation or spaces.
 * "DtMF" == "DTMF", "Beyoncé" == "beyonce", and OCR's "AyraStarr" == "Ayra Starr".
 */
export function norm(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "");
}

export type Connection = {
  artist_from: string | null;
  artist_to: string | null;
  shared_count: number | null;
  song: string | null;
  song_artist: string | null;
  play_count: number | null;
};

/**
 * Both twins should see the same "How you're connected" card, so it hashes to the same key.
 * The artist pair is sorted because the other twin may see the hop reversed.
 * Returns null when the card is incomplete (fuzzy scoring still applies).
 */
export function connectionFingerprint(c: Connection): string | null {
  const a = norm(c.artist_from);
  const b = norm(c.artist_to);
  const song = norm(c.song);
  if (!a || !b || !song || c.shared_count == null) return null;
  const key = [[a, b].sort().join("|"), c.shared_count, song, norm(c.song_artist), c.play_count ?? ""].join("#");
  return createHash("sha256").update(key).digest("hex").slice(0, 32);
}

export function dedupeArtists(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const name = raw.trim();
    const k = norm(name);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(name);
  }
  return out;
}
