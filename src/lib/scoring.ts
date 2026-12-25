import { getDb, runInTransaction } from "./db";
import { formatCardCode, generateQrToken } from "./auth";

export interface ScoringSettings {
  points_attendance: number;
  points_outcome: number;
  points_exact_score: number;
  vip_price_kzt: number;
  streak_enabled: boolean;
  streak_3_multiplier: number;
  streak_5_multiplier: number;
}

export function getScoringSettings(): ScoringSettings {
  const db = getDb();
  const rows = db.prepare(`SELECT key, value FROM settings`).all() as Array<{
    key: string;
    value: string;
  }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = (k: string, fallback: number) => {
    const v = Number(map.get(k));
    return Number.isFinite(v) ? v : fallback;
  };
  return {
    points_attendance: num("points_attendance", 10),
    points_outcome: num("points_outcome", 3),
    points_exact_score: num("points_exact_score", 10),
    vip_price_kzt: num("vip_price_kzt", 4990),
    streak_enabled: map.get("streak_enabled") === "1",
    streak_3_multiplier: num("streak_3_multiplier", 1.5),
    streak_5_multiplier: num("streak_5_multiplier", 2),
  };
}

export function updateScoringSettings(patch: Partial<ScoringSettings>): ScoringSettings {
  const db = getDb();
  const upsert = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `);

  runInTransaction(() => {
    if (patch.points_attendance !== undefined) {
      upsert.run("points_attendance", String(patch.points_attendance));
    }
    if (patch.points_outcome !== undefined) {
      upsert.run("points_outcome", String(patch.points_outcome));
    }
    if (patch.points_exact_score !== undefined) {
      upsert.run("points_exact_score", String(patch.points_exact_score));
    }
    if (patch.vip_price_kzt !== undefined) {
      upsert.run("vip_price_kzt", String(patch.vip_price_kzt));
    }
    if (patch.streak_enabled !== undefined) {
      upsert.run("streak_enabled", patch.streak_enabled ? "1" : "0");
    }
    if (patch.streak_3_multiplier !== undefined) {
      upsert.run("streak_3_multiplier", String(patch.streak_3_multiplier));
    }
    if (patch.streak_5_multiplier !== undefined) {
      upsert.run("streak_5_multiplier", String(patch.streak_5_multiplier));
    }
  });

  return getScoringSettings();
}

/**
 * Balance is ALWAYS calculated as the sum of non-voided ledger entries.
 */
export function getUserBalance(userId: number): number {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(points), 0) AS total FROM point_ledger WHERE user_id = ? AND voided_at IS NULL`
    )
    .get(userId) as { total: number };
  return Math.round((row?.total ?? 0) * 100) / 100;
}

/**
 * Computes consecutive club-viewing attendance streak for a user in a club.
 * Only counts matches where is_club_viewing = 1 ordered by kickoff_at.
 */
export function getUserViewingStreak(userId: number, clubId?: number): number {
  const db = getDb();
  const allMatches = (
    clubId
      ? db
          .prepare(
            `SELECT id, kickoff_at FROM matches WHERE is_club_viewing = 1 AND club_id = ?`
          )
          .all(clubId)
      : db
          .prepare(`SELECT id, kickoff_at FROM matches WHERE is_club_viewing = 1`)
          .all()
  ) as Array<{ id: number; kickoff_at: string }>;

  if (allMatches.length === 0) return 0;

  const checkins = db
    .prepare(
      `SELECT DISTINCT match_id FROM checkins WHERE user_id = ? AND cancelled_at IS NULL`
    )
    .all(userId) as Array<{ match_id: number }>;
  const attendedSet = new Set(checkins.map((c) => c.match_id));

  // Only matches that already started (or that the fan already attended, e.g. arrived
  // before kickoff) count. A missed past viewing breaks the streak.
  const now = Date.now();
  const relevant = allMatches
    .map((m) => ({ id: m.id, ts: Date.parse(m.kickoff_at) }))
    .filter((m) => attendedSet.has(m.id) || (Number.isFinite(m.ts) && m.ts <= now))
    .sort((a, b) => b.ts - a.ts || b.id - a.id);

  let streak = 0;
  for (const m of relevant) {
    if (!attendedSet.has(m.id)) break;
    streak++;
  }
  return streak;
}

export function issueMemberCard(userId: number) {
  return runInTransaction((db) => {
    const existing = db
      .prepare(`SELECT * FROM users WHERE id = ?`)
      .get(userId) as {
      id: number;
      card_number: number | null;
      card_code: string | null;
      qr_token: string | null;
      card_issued_at: string | null;
    } | undefined;

    if (!existing) {
      throw new Error("Пользователь не найден");
    }

    if (existing.card_number && existing.qr_token && existing.card_issued_at) {
      return existing;
    }

    const maxRow = db
      .prepare(`SELECT COALESCE(MAX(card_number), 0) AS max_num FROM users`)
      .get() as { max_num: number };
    const nextNum = (maxRow?.max_num ?? 0) + 1;
    const cardCode = formatCardCode(nextNum);
    const qrToken = generateQrToken(nextNum);

    db.prepare(`
      UPDATE users
      SET card_number = ?, card_code = ?, qr_token = ?, card_issued_at = datetime('now')
      WHERE id = ?
    `).run(nextNum, cardCode, qrToken, userId);

    return db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
  });
}

export function isPredictionOpen(match: {
  kickoff_at: string;
  status: string;
  predictions_locked: number;
}): boolean {
  if (match.status !== "scheduled") return false;
  if (match.predictions_locked === 1) return false;
  const kickoffMs = Date.parse(match.kickoff_at);
  if (Number.isFinite(kickoffMs) && Date.now() >= kickoffMs) {
    return false;
  }
  return true;
}

/**
 * Settles match final score and awards prediction points transactionally.
 * Re-running with corrected score cleanly voids previous prediction entries for this match.
 */
export function settleMatchScore(
  matchId: number,
  homeScore: number,
  awayScore: number,
  actor = "admin"
) {
  const settings = getScoringSettings();

  return runInTransaction((db) => {
    const match = db
      .prepare(`SELECT * FROM matches WHERE id = ?`)
      .get(matchId) as {
      id: number;
      club_id: number;
      home_team: string;
      away_team: string;
    } | undefined;

    if (!match) {
      throw new Error("Матч не найден");
    }

    // Save final score and close match
    db.prepare(`
      UPDATE matches
      SET home_score = ?, away_score = ?, status = 'finished', predictions_locked = 1, scored_at = datetime('now')
      WHERE id = ?
    `).run(homeScore, awayScore, matchId);

    // Void any previously issued prediction points for this match (idempotent recalculation)
    db.prepare(`
      UPDATE point_ledger
      SET voided_at = datetime('now'), voided_by = ?, void_reason = 'Пересчёт итогового счёта матча'
      WHERE match_id = ? AND type IN ('prediction_outcome', 'prediction_exact') AND voided_at IS NULL
    `).run(actor, matchId);

    const predictions = db
      .prepare(`
        SELECT p.id, p.user_id, p.home_score, p.away_score, u.full_name
        FROM predictions p
        JOIN users u ON u.id = p.user_id
        WHERE p.match_id = ?
      `)
      .all(matchId) as Array<{
      id: number;
      user_id: number;
      home_score: number;
      away_score: number;
      full_name: string;
    }>;

    const actualOutcome = Math.sign(homeScore - awayScore);
    const insertLedger = db.prepare(`
      INSERT INTO point_ledger (user_id, match_id, club_id, type, points, multiplier, note, created_by)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `);

    let exactCount = 0;
    let outcomeCount = 0;
    let totalPointsAwarded = 0;

    for (const p of predictions) {
      const predOutcome = Math.sign(p.home_score - p.away_score);
      if (p.home_score === homeScore && p.away_score === awayScore) {
        // Exact score replaces outcome points (NOT added together!)
        exactCount++;
        totalPointsAwarded += settings.points_exact_score;
        insertLedger.run(
          p.user_id,
          matchId,
          match.club_id,
          "prediction_exact",
          settings.points_exact_score,
          `Точный счёт ${p.home_score}:${p.away_score} (${match.home_team} — ${match.away_team})`,
          actor
        );
      } else if (predOutcome === actualOutcome) {
        outcomeCount++;
        totalPointsAwarded += settings.points_outcome;
        insertLedger.run(
          p.user_id,
          matchId,
          match.club_id,
          "prediction_outcome",
          settings.points_outcome,
          `Угадан исход (${p.home_score}:${p.away_score} при счёте ${homeScore}:${awayScore})`,
          actor
        );
      }
    }

    return {
      matchId,
      homeScore,
      awayScore,
      predictionsEvaluated: predictions.length,
      exactCount,
      outcomeCount,
      totalPointsAwarded,
    };
  });
}

export interface LeaderboardRow {
  rank: number;
  userId: number;
  fullName: string;
  cardCode: string | null;
  points: number;
  attendanceCount: number;
  clubs: Array<{ id: number; name: string; badgeText: string; accentColor: string }>;
  isVipIntent: boolean;
}

export function getLeaderboard(clubId?: number): LeaderboardRow[] {
  const db = getDb();

  const users = (
    clubId
      ? db
          .prepare(`
            SELECT
              u.id,
              u.full_name,
              u.card_code,
              COALESCE(SUM(CASE WHEN l.voided_at IS NULL THEN l.points ELSE 0 END), 0) AS points,
              (
                SELECT COUNT(*) FROM checkins c
                JOIN matches mm ON mm.id = c.match_id
                WHERE c.user_id = u.id AND c.cancelled_at IS NULL AND mm.club_id = ?
              ) AS attendance_count,
              EXISTS(SELECT 1 FROM vip_intents v WHERE v.user_id = u.id) AS is_vip_intent
            FROM users u
            JOIN club_memberships cm ON cm.user_id = u.id AND cm.club_id = ?
            LEFT JOIN point_ledger l ON l.user_id = u.id AND l.club_id = ?
            GROUP BY u.id
            ORDER BY points DESC, attendance_count DESC, u.created_at ASC
          `)
          .all(clubId, clubId, clubId)
      : db
          .prepare(`
            SELECT
              u.id,
              u.full_name,
              u.card_code,
              COALESCE(SUM(CASE WHEN l.voided_at IS NULL THEN l.points ELSE 0 END), 0) AS points,
              (SELECT COUNT(*) FROM checkins c WHERE c.user_id = u.id AND c.cancelled_at IS NULL) AS attendance_count,
              EXISTS(SELECT 1 FROM vip_intents v WHERE v.user_id = u.id) AS is_vip_intent
            FROM users u
            LEFT JOIN point_ledger l ON l.user_id = u.id
            GROUP BY u.id
            ORDER BY points DESC, attendance_count DESC, u.created_at ASC
          `)
          .all()
  ) as Array<{
    id: number;
    full_name: string;
    card_code: string | null;
    points: number;
    attendance_count: number;
    is_vip_intent: number;
  }>;

  const memberships = db
    .prepare(`
      SELECT cm.user_id, c.id, c.name, c.badge_text, c.accent_color
      FROM club_memberships cm
      JOIN clubs c ON c.id = cm.club_id
      ORDER BY c.sort_order ASC
    `)
    .all() as Array<{
    user_id: number;
    id: number;
    name: string;
    badge_text: string;
    accent_color: string;
  }>;

  const clubMap = new Map<
    number,
    Array<{ id: number; name: string; badgeText: string; accentColor: string }>
  >();
  for (const m of memberships) {
    const arr = clubMap.get(m.user_id) ?? [];
    arr.push({
      id: m.id,
      name: m.name,
      badgeText: m.badge_text,
      accentColor: m.accent_color,
    });
    clubMap.set(m.user_id, arr);
  }

  return users.map((u, idx) => ({
    rank: idx + 1,
    userId: u.id,
    fullName: u.full_name,
    cardCode: u.card_code,
    points: Math.round((u.points ?? 0) * 100) / 100,
    attendanceCount: u.attendance_count,
    clubs: clubMap.get(u.id) ?? [],
    isVipIntent: Boolean(u.is_vip_intent),
  }));
}
