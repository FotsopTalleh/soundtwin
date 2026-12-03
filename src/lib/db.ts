import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

// SQLite file on a persistent disk. In Docker, mount a volume at DATA_DIR.
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "soundtwin.db");

type GlobalWithDb = typeof globalThis & { __soundtwinDb?: DatabaseSync };
const g = globalThis as GlobalWithDb;

function open(): DatabaseSync {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH, { timeout: 5000 });
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name  TEXT NOT NULL,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- What the user knows about themselves
    CREATE TABLE IF NOT EXISTS profiles (
      user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      city         TEXT NOT NULL,
      country      TEXT NOT NULL,
      lat          REAL,
      lon          REAL,
      wrapped_age  INTEGER,          -- listening age from their own Wrapped
      actual_age   INTEGER,
      star_sign    TEXT NOT NULL,
      joined_month TEXT,             -- YYYY-MM
      top_artists  TEXT NOT NULL,    -- JSON array of display names (5-20)
      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- What Spotify told the user about their twin (from the screenshots)
    CREATE TABLE IF NOT EXISTS twin_claims (
      user_id        INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      twin_city      TEXT NOT NULL,
      twin_country   TEXT NOT NULL,
      twin_lat       REAL,
      twin_lon       REAL,
      twin_age       INTEGER,
      twin_sign      TEXT NOT NULL,
      twin_listens   TEXT,
      twin_joined    TEXT,           -- YYYY-MM
      artist_from    TEXT,
      artist_to      TEXT,
      shared_count   INTEGER,
      song           TEXT,
      song_artist    TEXT,
      play_count     INTEGER,
      fingerprint    TEXT,
      updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_claims_fp ON twin_claims(fingerprint);

    CREATE TABLE IF NOT EXISTS matches (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_a     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_b     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      score      INTEGER NOT NULL,
      breakdown  TEXT NOT NULL,
      a_status   TEXT NOT NULL DEFAULT 'pending',   -- pending | accepted | declined
      b_status   TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_a, user_b),
      CHECK (user_a < user_b)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id   INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      sender_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body       TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_messages_match ON messages(match_id, id);

    CREATE TABLE IF NOT EXISTS reports (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id    INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason      TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  migrate(db);
  return db;
}

/** Ordered schema changes. Each runs once; PRAGMA user_version records progress. */
const MIGRATIONS: string[] = [
  // 1: email verification, session revocation, notification preferences, tokens, rate limits, outbox
  `
  ALTER TABLE users ADD COLUMN email_verified_at TEXT;
  ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE users ADD COLUMN notify_matches INTEGER NOT NULL DEFAULT 1;

  CREATE TABLE auth_tokens (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose    TEXT NOT NULL,              -- verify_email | reset_password
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,           -- unix ms
    used_at    INTEGER
  );
  CREATE INDEX idx_tokens_user ON auth_tokens(user_id, purpose);

  CREATE TABLE rate_limits (
    key          TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,         -- unix ms
    count        INTEGER NOT NULL
  );

  CREATE TABLE email_outbox (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    to_addr         TEXT NOT NULL,
    subject         TEXT NOT NULL,
    html            TEXT NOT NULL,
    text            TEXT NOT NULL,
    headers         TEXT,                  -- JSON
    status          TEXT NOT NULL DEFAULT 'queued',  -- queued | sent | failed
    attempts        INTEGER NOT NULL DEFAULT 0,
    next_attempt_at INTEGER NOT NULL,
    last_error      TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    sent_at         TEXT
  );
  CREATE INDEX idx_outbox_due ON email_outbox(status, next_attempt_at);
  `,
  // 2: in-app notifications
  `
  CREATE TABLE notifications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type       TEXT NOT NULL,              -- match_found | match_confirmed | chat_open | message
    title      TEXT NOT NULL,
    body       TEXT NOT NULL,
    link       TEXT,
    match_id   INTEGER REFERENCES matches(id) ON DELETE CASCADE,
    read_at    TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_notifications_user ON notifications(user_id, read_at, id);
  `,
];

function migrate(db: DatabaseSync) {
  const { user_version: current } = db.prepare("PRAGMA user_version").get() as { user_version: number };
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN IMMEDIATE");
    try {
      // Re-check inside the lock in case another process migrated first.
      const { user_version } = db.prepare("PRAGMA user_version").get() as { user_version: number };
      if (user_version > v) {
        db.exec("COMMIT");
        continue;
      }
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
}

function getDb(): DatabaseSync {
  return g.__soundtwinDb ?? (g.__soundtwinDb = open());
}

// node:sqlite returns null-prototype rows, which React refuses to pass to client components.
const plain = <T,>(row: T): T => (row && typeof row === "object" ? ({ ...row } as T) : row);

// Opened lazily on first query, so builds and imports don't touch the file.
export const db = new Proxy({} as DatabaseSync, {
  get(_t, prop) {
    const real = getDb();
    if (prop === "prepare") {
      return (sql: string) => {
        const stmt = real.prepare(sql);
        return new Proxy(stmt, {
          get(s, p) {
            if (p === "get") return (...args: never[]) => plain(s.get(...args));
            if (p === "all") return (...args: never[]) => s.all(...args).map(plain);
            const v = Reflect.get(s, p, s);
            return typeof v === "function" ? v.bind(s) : v;
          },
        });
      };
    }
    const v = Reflect.get(real, prop, real);
    return typeof v === "function" ? v.bind(real) : v;
  },
});
