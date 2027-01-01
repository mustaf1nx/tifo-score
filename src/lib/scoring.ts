import { spentMessage } from "@/lib/guardBalance";
import { achievementDefaults } from "./achievements";
import { queryAll, queryOne, runInTransaction } from "./db";
import { computeEffectiveVipStatus, formatCardCode, generateQrToken, VipStatus } from "./auth";

export interface ScoringSettings {
  achievement_rewards: Record<string,number>;
  points_attendance: number;
  points_outcome: number;
  points_exact_score: number;
  points_birthday: number;
  points_referral: number;
  vip_price_kzt: number;
  streak_enabled: boolean;
  streak_3_multiplier: number;
  streak_5_multiplier: number;
  kaspi_pay_url: string;
  kaspi_phone: string;
  support_telegram: string;
  telegram_chat_id: string;
}

export async function getScoringSettings(): Promise<ScoringSettings> {
  const rows = await queryAll<{ key: string; value: string }>(
    `SELECT key, value FROM settings`
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = (k: string, fallback: number) => {
    const v = Number(map.get(k));
    return Number.isFinite(v) ? v : fallback;
  };
  return {
    achievement_rewards: {...achievementDefaults,...JSON.parse(map.get("achievement_rewards") ?? "{}")},
    points_attendance: num("points_attendance", 10),
    points_outcome: num("points_outcome", 3),
    points_exact_score: num("points_exact_score", 10),
    points_birthday: num("points_birthday", 20),
    points_referral: num("points_referral", 10),
    vip_price_kzt: num("vip_price_kzt", 4990),
    streak_enabled: map.get("streak_enabled") === "1",
    streak_3_multiplier: num("streak_3_multiplier", 1.5),
    streak_5_multiplier: num("streak_5_multiplier", 2),
    kaspi_pay_url: map.get("kaspi_pay_url") ?? "",
    kaspi_phone: map.get("kaspi_phone") ?? "",
    support_telegram: map.get("support_telegram") ?? "",
    telegram_chat_id: map.get("telegram_chat_id") ?? "",
  };
}

export async function updateScoringSettings(
  patch: Partial<ScoringSettings>
): Promise<ScoringSettings> {
  await runInTransaction(async (client) => {
    const upsert = async (key: string, value: string) => {
      await client.query(
        `INSERT INTO settings (key, value, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [key, value]
      );
    };

    if(patch.achievement_rewards) await upsert("achievement_rewards", JSON.stringify(patch.achievement_rewards));
    if (patch.points_attendance !== undefined) {
      await upsert("points_attendance", String(patch.points_attendance));
    }
    if (patch.points_outcome !== undefined) {
      await upsert("points_outcome", String(patch.points_outcome));
    }
    if (patch.points_exact_score !== undefined) {
      await upsert("points_exact_score", String(patch.points_exact_score));
    }
    if (patch.points_birthday !== undefined) {
      await upsert("points_birthday", String(patch.points_birthday));
    }
    if (patch.points_referral !== undefined) {
      await upsert("points_referral", String(patch.points_referral));
    }
    if (patch.telegram_chat_id !== undefined) {
      await upsert("telegram_chat_id", String(patch.telegram_chat_id).trim().slice(0, 64));
    }
    if (patch.vip_price_kzt !== undefined) {
      await upsert("vip_price_kzt", String(patch.vip_price_kzt));
    }
    if (patch.streak_enabled !== undefined) {
      await upsert("streak_enabled", patch.streak_enabled ? "1" : "0");
    }
    if (patch.streak_3_multiplier !== undefined) {
      await upsert("streak_3_multiplier", String(patch.streak_3_multiplier));
    }
    if (patch.streak_5_multiplier !== undefined) {
      await upsert("streak_5_multiplier", String(patch.streak_5_multiplier));
    }
    if (patch.kaspi_pay_url !== undefined) {
      await upsert("kaspi_pay_url", String(patch.kaspi_pay_url).trim().slice(0, 300));
    }
    if (patch.kaspi_phone !== undefined) {
      await upsert("kaspi_phone", String(patch.kaspi_phone).trim().slice(0, 60));
    }
    if (patch.support_telegram !== undefined) {
      await upsert("support_telegram", String(patch.support_telegram).trim().slice(0, 100));
    }
  });

  return getScoringSettings();
}

export async function getUserBalance(userId: number): Promise<number> {
  const row = await queryOne<{ total: number }>(
    `SELECT COALESCE(SUM(points), 0)::double precision AS total
     FROM point_ledger
     WHERE user_id = $1 AND voided_at IS NULL`,
    [userId]
  );
  return Math.round((Number(row?.total) || 0) * 100) / 100;
}

export async function getUserViewingStreak(
  userId: number,
  clubId?: number
): Promise<number> {
  const allMatches = clubId
    ? await queryAll<{ id: number; kickoff_at: string | Date }>(
        `SELECT id, kickoff_at FROM matches WHERE is_club_viewing = TRUE AND club_id = $1`,
        [clubId]
      )
    : await queryAll<{ id: number; kickoff_at: string | Date }>(
        `SELECT id, kickoff_at FROM matches WHERE is_club_viewing = TRUE`
      );

  if (allMatches.length === 0) return 0;

  const checkins = await queryAll<{ match_id: number }>(
    `SELECT DISTINCT match_id FROM checkins WHERE user_id = $1 AND cancelled_at IS NULL`,
    [userId]
  );
  const attendedSet = new Set(checkins.map((c) => c.match_id));

  const now = Date.now();
  const relevant = allMatches
    .map((m) => ({ id: m.id, ts: new Date(m.kickoff_at).getTime() }))
    .filter((m) => attendedSet.has(m.id) || (Number.isFinite(m.ts) && m.ts <= now))
    .sort((a, b) => b.ts - a.ts || b.id - a.id);

  let streak = 0;
  for (const m of relevant) {
    if (!attendedSet.has(m.id)) break;
    streak++;
  }
  return streak;
}

export async function issueMemberCard(userId: number) {
  return runInTransaction(async (client) => {
    // Advisory lock ensures sequential card_number has zero race conditions under concurrent signups
    await client.query(`SELECT pg_advisory_xact_lock(7150001)`);

    const existingRes = await client.query<{
      id: number;
      card_number: number | null;
      card_code: string | null;
      qr_token: string | null;
      card_issued_at: string | Date | null;
    }>(`SELECT id, card_number, card_code, qr_token, card_issued_at FROM users WHERE id = $1`, [
      userId,
    ]);
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new Error("Пользователь не найден");
    }
    if (existing.card_number && existing.qr_token && existing.card_issued_at) {
      return existing;
    }

    const maxRes = await client.query<{ max_num: number }>(
      `SELECT COALESCE(MAX(card_number), 0)::int AS max_num FROM users`
    );
    const nextNum = (maxRes.rows[0]?.max_num ?? 0) + 1;
    const cardCode = formatCardCode(nextNum);
    const qrToken = generateQrToken(nextNum);

    const updatedRes = await client.query<{
      id: number;
      card_number: number;
      card_code: string;
      qr_token: string;
      card_issued_at: string | Date;
    }>(
      `UPDATE users
       SET card_number = $1, card_code = $2, qr_token = $3, card_issued_at = NOW()
       WHERE id = $4
       RETURNING id, card_number, card_code, qr_token, card_issued_at`,
      [nextNum, cardCode, qrToken, userId]
    );
    return updatedRes.rows[0];
  });
}

export function isPredictionOpen(match: {
  kickoff_at: string | Date;
  status: string;
  predictions_locked: boolean;
}): boolean {
  if (match.status !== "scheduled") return false;
  if (match.predictions_locked) return false;
  const kickoffMs = new Date(match.kickoff_at).getTime();
  if (Number.isFinite(kickoffMs) && Date.now() >= kickoffMs) {
    return false;
  }
  return true;
}

export async function settleMatchScore(
  matchId: number,
  homeScore: number,
  awayScore: number,
  actor = "admin",
  expected?: import("./football").FixtureKey,
) {
  const settings = await getScoringSettings();

  return runInTransaction(async (client) => {
    const matchRes = await client.query<{
      id: number;
      club_id: number;
      home_team: string;
      away_team: string;
      status: string;
      scored_at: Date | null;
      kickoff_at: Date;
      tournament: string;
    }>(`SELECT id, club_id, home_team, away_team, status, scored_at, kickoff_at, tournament FROM matches WHERE id = $1 FOR UPDATE`, [
      matchId,
    ]);
    const match = matchRes.rows[0];
    if (!match) {
      throw new Error("Матч не найден");
    }

    // A manual correction or another worker may have won the race during fetch.
    if (expected && (match.status === "finished" || match.scored_at ||
        match.home_team !== expected.home || match.away_team !== expected.away ||
        match.tournament !== expected.competition ||
        match.kickoff_at.getTime() !== new Date(expected.kickoff).getTime())) return null;

    await client.query(
      `UPDATE matches
       SET home_score = $1, away_score = $2, status = 'finished', predictions_locked = TRUE, scored_at = NOW()
       WHERE id = $3`,
      [homeScore, awayScore, matchId]
    );

    // Lock existing winners in a stable order before reversing their awards.
    const affected = await client.query(
      "SELECT id FROM users WHERE id IN (SELECT user_id FROM point_ledger WHERE match_id=$1 AND type IN ('prediction_exact','prediction_outcome') AND voided_at IS NULL) ORDER BY id FOR UPDATE",
      [matchId]
    );
    await client.query(
      `UPDATE point_ledger
       SET voided_at = NOW(), voided_by = $1, void_reason = 'Пересчёт итогового счёта матча'
       WHERE match_id = $2 AND type IN ('prediction_outcome', 'prediction_exact') AND voided_at IS NULL`,
      [actor, matchId]
    );

    const predsRes = await client.query<{
      id: number;
      user_id: number;
      home_score: number;
      away_score: number;
    }>(
      `SELECT id, user_id, home_score, away_score FROM predictions WHERE match_id = $1`,
      [matchId]
    );

    const actualOutcome = Math.sign(homeScore - awayScore);
    let exactCount = 0;
    let outcomeCount = 0;
    let totalPointsAwarded = 0;

    for (const p of predsRes.rows) {
      const predOutcome = Math.sign(p.home_score - p.away_score);
      if (p.home_score === homeScore && p.away_score === awayScore) {
        exactCount++;
        totalPointsAwarded += settings.points_exact_score;
        await client.query(
          `INSERT INTO point_ledger (user_id, match_id, club_id, type, points, multiplier, note, created_by)
           VALUES ($1, $2, $3, 'prediction_exact', $4, 1, $5, $6)`,
          [
            p.user_id,
            matchId,
            match.club_id,
            settings.points_exact_score,
            `Точный счёт ${p.home_score}:${p.away_score} (${match.home_team} — ${match.away_team})`,
            actor,
          ]
        );
      } else if (predOutcome === actualOutcome) {
        outcomeCount++;
        totalPointsAwarded += settings.points_outcome;
        await client.query(
          `INSERT INTO point_ledger (user_id, match_id, club_id, type, points, multiplier, note, created_by)
           VALUES ($1, $2, $3, 'prediction_outcome', $4, 1, $5, $6)`,
          [
            p.user_id,
            matchId,
            match.club_id,
            settings.points_outcome,
            `Угадан исход (${p.home_score}:${p.away_score} при счёте ${homeScore}:${awayScore})`,
            actor,
          ]
        );
      }
    }

    if (affected.rowCount) {
      const debt = await client.query(
        "SELECT user_id FROM point_ledger WHERE user_id=ANY($1::int[]) AND voided_at IS NULL GROUP BY user_id HAVING ROUND(SUM(points)::numeric,2)<0 LIMIT 1",
        [affected.rows.map(row=>row.id)]
      );
      if (debt.rowCount) throw new Error(spentMessage);
    }
    return {
      matchId,
      homeScore,
      awayScore,
      predictionsEvaluated: predsRes.rows.length,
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
  isVipActive: boolean;
  isVipIntent: boolean;
}

export async function getLeaderboard(clubId?: number): Promise<LeaderboardRow[]> {
  const users = clubId
    ? await queryAll<{
        id: number;
        full_name: string;
        card_code: string | null;
        vip_status: VipStatus;
        vip_expires_at: string | Date | null;
        points: number;
        attendance_count: number;
        is_vip_intent: boolean;
      }>(
        `SELECT
           u.id,
           u.full_name,
           u.card_code,
           u.vip_status,
           u.vip_expires_at,
           COALESCE(SUM(CASE WHEN l.voided_at IS NULL THEN l.points ELSE 0 END), 0)::double precision AS points,
           (
             SELECT COUNT(*)::int FROM checkins c
             JOIN matches mm ON mm.id = c.match_id
             WHERE c.user_id = u.id AND c.cancelled_at IS NULL AND mm.club_id = $1
           ) AS attendance_count,
           EXISTS(SELECT 1 FROM vip_intents v WHERE v.user_id = u.id) AS is_vip_intent
         FROM users u
         JOIN club_memberships cm ON cm.user_id = u.id AND cm.club_id = $1
         LEFT JOIN point_ledger l ON l.user_id = u.id AND l.club_id = $1
         GROUP BY u.id
         ORDER BY points DESC, attendance_count DESC, u.created_at ASC`,
        [clubId]
      )
    : await queryAll<{
        id: number;
        full_name: string;
        card_code: string | null;
        vip_status: VipStatus;
        vip_expires_at: string | Date | null;
        points: number;
        attendance_count: number;
        is_vip_intent: boolean;
      }>(
        `SELECT
           u.id,
           u.full_name,
           u.card_code,
           u.vip_status,
           u.vip_expires_at,
           COALESCE(SUM(CASE WHEN l.voided_at IS NULL THEN l.points ELSE 0 END), 0)::double precision AS points,
           (
             SELECT COUNT(*)::int FROM checkins c
             WHERE c.user_id = u.id AND c.cancelled_at IS NULL
           ) AS attendance_count,
           EXISTS(SELECT 1 FROM vip_intents v WHERE v.user_id = u.id) AS is_vip_intent
         FROM users u
         LEFT JOIN point_ledger l ON l.user_id = u.id
         GROUP BY u.id
         ORDER BY points DESC, attendance_count DESC, u.created_at ASC`
      );

  const memberships = await queryAll<{
    user_id: number;
    id: number;
    name: string;
    badge_text: string;
    accent_color: string;
  }>(
    `SELECT cm.user_id, c.id, c.name, c.badge_text, c.accent_color
     FROM club_memberships cm
     JOIN clubs c ON c.id = cm.club_id
     ORDER BY c.sort_order ASC`
  );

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
    points: Math.round((Number(u.points) || 0) * 100) / 100,
    attendanceCount: Number(u.attendance_count) || 0,
    clubs: clubMap.get(u.id) ?? [],
    isVipActive: computeEffectiveVipStatus(u) === "active",
    isVipIntent: Boolean(u.is_vip_intent),
  }));
}

/**
 * Checks whether today (Asia/Almaty UTC+5) is within ±3 days of the member's birthday.
 */
export function getBirthdayWindowInfo(birthDateIso: string | null): {
  isBirthdayWindow: boolean;
  isExactBirthday: boolean;
  daysUntil: number | null;
  currentYear: number;
} {
  const nowAlmaty = new Date(Date.now() + 5 * 60 * 60 * 1000);
  const currentYear = nowAlmaty.getUTCFullYear();
  if (!birthDateIso || birthDateIso.length < 10) {
    return { isBirthdayWindow: false, isExactBirthday: false, daysUntil: null, currentYear };
  }
  const month = Number(birthDateIso.slice(5, 7));
  const day = Number(birthDateIso.slice(8, 10));
  if (!Number.isInteger(month) || !Number.isInteger(day)) {
    return { isBirthdayWindow: false, isExactBirthday: false, daysUntil: null, currentYear };
  }

  const todayMidnight = Date.UTC(
    currentYear,
    nowAlmaty.getUTCMonth(),
    nowAlmaty.getUTCDate()
  );

  const candidates = [
    Date.UTC(currentYear - 1, month - 1, day),
    Date.UTC(currentYear, month - 1, day),
    Date.UTC(currentYear + 1, month - 1, day),
  ];

  let minAbsDiff = Infinity;
  let signedDiff = 0;
  for (const c of candidates) {
    const diffDays = Math.round((c - todayMidnight) / (24 * 60 * 60 * 1000));
    if (Math.abs(diffDays) < minAbsDiff) {
      minAbsDiff = Math.abs(diffDays);
      signedDiff = diffDays;
    }
  }

  const nextCandidate =
    Date.UTC(currentYear, month - 1, day) >= todayMidnight
      ? Date.UTC(currentYear, month - 1, day)
      : Date.UTC(currentYear + 1, month - 1, day);
  const daysUntil = Math.round((nextCandidate - todayMidnight) / (24 * 60 * 60 * 1000));

  return {
    isBirthdayWindow: Math.abs(signedDiff) <= 3,
    isExactBirthday: signedDiff === 0,
    daysUntil,
    currentYear,
  };
}
