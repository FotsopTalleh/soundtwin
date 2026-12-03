import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { OnboardingSchema } from "@/lib/schemas";
import { geocode } from "@/lib/geo";
import { connectionFingerprint, dedupeArtists } from "@/lib/normalize";
import { matchAndNotify } from "@/lib/emails";
import { enforce } from "@/lib/ratelimit";
import { readJson } from "@/lib/request";

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const limited = enforce(["profileSavePerUser", user.id]);
  if (limited) return limited;

  const parsed = OnboardingSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json({ error: issue ? `${issue.path.join(".")}: ${issue.message}` : "Invalid input" }, { status: 400 });
  }
  const { me, twin, connection } = parsed.data;
  const artists = dedupeArtists(me.topArtists);
  if (artists.length < 5) return NextResponse.json({ error: "Add at least 5 different artists" }, { status: 400 });

  const [myGeo, twinGeo] = await Promise.all([geocode(me.city, me.country), geocode(twin.city, twin.country)]);
  const conn = {
    artist_from: connection.artistFrom,
    artist_to: connection.artistTo,
    shared_count: connection.sharedTopArtists,
    song: connection.song,
    song_artist: connection.songArtist,
    play_count: connection.playCount,
  };

  db.prepare(
    `INSERT INTO profiles (user_id, city, country, lat, lon, wrapped_age, actual_age, star_sign, joined_month, top_artists, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET city=excluded.city, country=excluded.country, lat=excluded.lat, lon=excluded.lon,
       wrapped_age=excluded.wrapped_age, actual_age=excluded.actual_age, star_sign=excluded.star_sign,
       joined_month=excluded.joined_month, top_artists=excluded.top_artists, updated_at=excluded.updated_at`,
  ).run(
    user.id, me.city, me.country, myGeo?.lat ?? null, myGeo?.lon ?? null,
    me.wrappedAge, me.actualAge, me.starSign, me.joinedMonth, JSON.stringify(artists),
  );

  db.prepare(
    `INSERT INTO twin_claims (user_id, twin_city, twin_country, twin_lat, twin_lon, twin_age, twin_sign, twin_listens, twin_joined,
       artist_from, artist_to, shared_count, song, song_artist, play_count, fingerprint, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET twin_city=excluded.twin_city, twin_country=excluded.twin_country,
       twin_lat=excluded.twin_lat, twin_lon=excluded.twin_lon, twin_age=excluded.twin_age, twin_sign=excluded.twin_sign,
       twin_listens=excluded.twin_listens, twin_joined=excluded.twin_joined, artist_from=excluded.artist_from,
       artist_to=excluded.artist_to, shared_count=excluded.shared_count, song=excluded.song, song_artist=excluded.song_artist,
       play_count=excluded.play_count, fingerprint=excluded.fingerprint, updated_at=excluded.updated_at`,
  ).run(
    user.id, twin.city, twin.country, twinGeo?.lat ?? null, twinGeo?.lon ?? null, twin.age, twin.starSign,
    twin.usuallyListens, twin.joinedMonth, conn.artist_from, conn.artist_to, conn.shared_count, conn.song,
    conn.song_artist, conn.play_count, connectionFingerprint(conn),
  );

  const found = await matchAndNotify(user.id);
  return NextResponse.json({ ok: true, found, verified: user.verified });
}
