import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const dbPath = process.env.DB_PATH
  ? path.resolve(process.cwd(), process.env.DB_PATH)
  : path.resolve(__dirname, "../data/tindog.db");

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      email      TEXT UNIQUE NOT NULL,
      password   TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS dogs (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      name       TEXT NOT NULL,
      breed      TEXT NOT NULL,
      age        INTEGER NOT NULL DEFAULT 1,
      gender     TEXT NOT NULL DEFAULT 'unknown',
      city       TEXT NOT NULL DEFAULT '',
      bio        TEXT NOT NULL DEFAULT '',
      photo      TEXT NOT NULL DEFAULT '',
      is_demo    INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS swipes (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      swiper_id   INTEGER NOT NULL REFERENCES dogs(id) ON DELETE CASCADE,
      target_id   INTEGER NOT NULL REFERENCES dogs(id) ON DELETE CASCADE,
      liked       INTEGER NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (swiper_id, target_id)
    );

    CREATE TABLE IF NOT EXISTS matches (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      dog_a       INTEGER NOT NULL REFERENCES dogs(id) ON DELETE CASCADE,
      dog_b       INTEGER NOT NULL REFERENCES dogs(id) ON DELETE CASCADE,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (dog_a, dog_b)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id    INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      sender_id   INTEGER NOT NULL REFERENCES dogs(id) ON DELETE CASCADE,
      body        TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_swipes_swiper ON swipes(swiper_id);
    CREATE INDEX IF NOT EXISTS idx_messages_match ON messages(match_id);
  `);
}
