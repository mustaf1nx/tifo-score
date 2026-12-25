import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export type SQLInputValue = string | number | bigint | Uint8Array | null;

const globalForDb = globalThis as unknown as {
  __tifoDb?: DatabaseSync;
  __tifoDbInitialized?: boolean;
};

function getDbPath(): string {
  if (process.env.DATABASE_PATH) {
    return path.resolve(process.env.DATABASE_PATH);
  }
  return path.join(process.cwd(), "data", "tifo-score.db");
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS clubs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      accent_color TEXT NOT NULL DEFAULT '#DA291C',
      badge_text TEXT NOT NULL DEFAULT 'FC',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone_raw TEXT NOT NULL,
      phone_normalized TEXT NOT NULL UNIQUE,
      card_number INTEGER UNIQUE,
      card_code TEXT UNIQUE,
      qr_token TEXT UNIQUE,
      access_token TEXT NOT NULL UNIQUE,
      card_issued_at TEXT,
      is_test INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS club_memberships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, club_id)
    );

    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
      home_team TEXT NOT NULL,
      away_team TEXT NOT NULL,
      tournament TEXT NOT NULL DEFAULT 'АПЛ',
      location TEXT NOT NULL DEFAULT 'Просмотр в баре (Алматы)',
      kickoff_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'finished')),
      predictions_locked INTEGER NOT NULL DEFAULT 0,
      is_club_viewing INTEGER NOT NULL DEFAULT 1,
      home_score INTEGER,
      away_score INTEGER,
      scored_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      home_score INTEGER NOT NULL CHECK (home_score >= 0 AND home_score <= 25),
      away_score INTEGER NOT NULL CHECK (away_score >= 0 AND away_score <= 25),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, match_id)
    );

    CREATE TABLE IF NOT EXISTS checkins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      scanned_by TEXT NOT NULL DEFAULT 'admin',
      scanned_at TEXT NOT NULL DEFAULT (datetime('now')),
      cancelled_at TEXT,
      cancelled_by TEXT,
      cancel_reason TEXT
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_checkins_active_unique
      ON checkins(user_id, match_id)
      WHERE cancelled_at IS NULL;

    CREATE TABLE IF NOT EXISTS point_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      match_id INTEGER REFERENCES matches(id) ON DELETE SET NULL,
      club_id INTEGER REFERENCES clubs(id) ON DELETE SET NULL,
      checkin_id INTEGER REFERENCES checkins(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK (type IN ('attendance', 'prediction_outcome', 'prediction_exact', 'manual_adjustment')),
      points REAL NOT NULL,
      multiplier REAL NOT NULL DEFAULT 1,
      note TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'system',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      voided_at TEXT,
      voided_by TEXT,
      void_reason TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_ledger_user_active
      ON point_ledger(user_id, voided_at);

    CREATE INDEX IF NOT EXISTS idx_ledger_match
      ON point_ledger(match_id, type, voided_at);

    CREATE TABLE IF NOT EXISTS vip_intents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      price_kzt INTEGER NOT NULL DEFAULT 4990,
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Seed default configurable settings (insert only if missing so admin edits persist)
  const defaultSettings: Array<[string, string]> = [
    ["points_attendance", "10"],
    ["points_outcome", "3"],
    ["points_exact_score", "10"],
    ["vip_price_kzt", "4990"],
    ["streak_enabled", "0"],
    ["streak_3_multiplier", "1.5"],
    ["streak_5_multiplier", "2"],
  ];

  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`
  );
  for (const [k, v] of defaultSettings) {
    insertSetting.run(k, v);
  }

  // Seed initial communities from TZ
  const clubCount = db.prepare(`SELECT COUNT(*) AS cnt FROM clubs`).get() as {
    cnt: number;
  };
  if (clubCount.cnt === 0) {
    const insertClub = db.prepare(`
      INSERT INTO clubs (slug, name, subtitle, description, accent_color, badge_text, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertClub.run(
      "united-of-almaty",
      "United of Almaty",
      "Официальное сообщество болельщиков «Манчестер Юнайтед»",
      "Совместные просмотры матчей в Алматы, прогнозы, рейтинг болельщиков и клубные подарки.",
      "#DA291C",
      "UOA",
      1
    );
    insertClub.run(
      "madridistas-almaty",
      "Madridistas Almaty",
      "Сообщество болельщиков «Реал Мадрид» в Алматы",
      "Просмотры Ла Лиги и Лиги чемпионов, прогнозы на матчи и закрытые встречи фанатов.",
      "#C9A227",
      "RMA",
      2
    );
  }

  // Seed initial test match from TZ: Manchester United vs Nottingham Forest, 27 Dec 2026 21:30 (+05:00)
  const matchCount = db.prepare(`SELECT COUNT(*) AS cnt FROM matches`).get() as {
    cnt: number;
  };
  if (matchCount.cnt === 0) {
    const uoa = db
      .prepare(`SELECT id FROM clubs WHERE slug = ?`)
      .get("united-of-almaty") as { id: number } | undefined;
    if (uoa) {
      db.prepare(`
        INSERT INTO matches (
          club_id, home_team, away_team, tournament, location, kickoff_at, status, is_club_viewing
        ) VALUES (?, ?, ?, ?, ?, ?, 'scheduled', 1)
      `).run(
        uoa.id,
        "Манчестер Юнайтед",
        "Ноттингем Форест",
        "Премьер-лига · Просмотр #1",
        "Просмотр United of Almaty (Алматы)",
        "2026-12-27T21:30:00+05:00"
      );
    }
  }
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__tifoDb) {
    const dbPath = getDbPath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    globalForDb.__tifoDb = new DatabaseSync(dbPath);
  }
  if (!globalForDb.__tifoDbInitialized) {
    initSchema(globalForDb.__tifoDb);
    globalForDb.__tifoDbInitialized = true;
  }
  return globalForDb.__tifoDb;
}

export function runInTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}
