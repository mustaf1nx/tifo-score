import { NextResponse } from "next/server";
import { getDb, runInTransaction } from "@/lib/db";
import {
  formatPhoneDisplay,
  isAdminAuthenticated,
  normalizePhone,
  UserRecord,
} from "@/lib/auth";
import {
  getScoringSettings,
  getUserBalance,
  getUserViewingStreak,
} from "@/lib/scoring";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: "У вас нет прав администратора для сканирования" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const rawCode = String(body.code ?? "").trim();
    const matchId = Number(body.matchId);

    if (!rawCode) {
      return NextResponse.json(
        { status: "invalid", error: "Пустой код сканирования" },
        { status: 400 }
      );
    }

    if (!Number.isInteger(matchId) || matchId <= 0) {
      return NextResponse.json(
        { status: "invalid", error: "Выберите матч для отметки" },
        { status: 400 }
      );
    }

    const db = getDb();
    const match = db
      .prepare(`SELECT * FROM matches WHERE id = ?`)
      .get(matchId) as
      | {
          id: number;
          club_id: number;
          home_team: string;
          away_team: string;
          is_club_viewing: number;
        }
      | undefined;

    if (!match) {
      return NextResponse.json(
        { status: "not_found", error: "Матч не найден" },
        { status: 404 }
      );
    }

    // Resolve user by exact QR token, card code (TS-0001), numeric card number, or phone
    const upper = rawCode.toUpperCase();
    const numericCandidate = Number(rawCode.replace(/^TS-?/i, ""));
    const phoneCandidate = normalizePhone(rawCode);

    let user = db
      .prepare(`SELECT * FROM users WHERE qr_token = ? OR UPPER(card_code) = ?`)
      .get(rawCode, upper) as UserRecord | undefined;

    if (!user && Number.isInteger(numericCandidate) && numericCandidate > 0 && rawCode.length <= 8) {
      user = db
        .prepare(`SELECT * FROM users WHERE card_number = ?`)
        .get(numericCandidate) as UserRecord | undefined;
    }

    if (!user && phoneCandidate.length >= 10) {
      user = db
        .prepare(`SELECT * FROM users WHERE phone_normalized = ?`)
        .get(phoneCandidate) as UserRecord | undefined;
    }

    if (!user) {
      return NextResponse.json(
        {
          status: "not_found",
          error: `Участник по коду «${rawCode}» не найден`,
        },
        { status: 404 }
      );
    }

    const settings = getScoringSettings();

    const result = runInTransaction((txDb) => {
      // Idempotency check: active checkin for (user_id, match_id)
      const existingCheckin = txDb
        .prepare(`
          SELECT id, scanned_at FROM checkins
          WHERE user_id = ? AND match_id = ? AND cancelled_at IS NULL
        `)
        .get(user.id, match.id) as { id: number; scanned_at: string } | undefined;

      if (existingCheckin) {
        return {
          status: "already_checked_in" as const,
          checkinId: existingCheckin.id,
          scannedAt: existingCheckin.scanned_at,
          pointsAwarded: 0,
          multiplier: 1,
          streak: getUserViewingStreak(user.id, match.club_id),
        };
      }

      // Insert active checkin
      const checkinInfo = txDb
        .prepare(`
          INSERT INTO checkins (user_id, match_id, scanned_by)
          VALUES (?, ?, 'admin')
        `)
        .run(user.id, match.id);
      const checkinId = Number(checkinInfo.lastInsertRowid);

      // Compute streak after this checkin
      const streak = match.is_club_viewing
        ? getUserViewingStreak(user.id, match.club_id)
        : 0;

      let multiplier = 1;
      if (settings.streak_enabled && match.is_club_viewing) {
        if (streak >= 5) {
          multiplier = settings.streak_5_multiplier;
        } else if (streak >= 3) {
          multiplier = settings.streak_3_multiplier;
        }
      }

      const pointsAwarded =
        Math.round(settings.points_attendance * multiplier * 100) / 100;

      const note =
        multiplier > 1
          ? `Пришёл на просмотр (${match.home_team} — ${match.away_team}, серия ${streak}, ×${multiplier})`
          : `Пришёл на просмотр (${match.home_team} — ${match.away_team})`;

      txDb
        .prepare(`
          INSERT INTO point_ledger (user_id, match_id, club_id, checkin_id, type, points, multiplier, note, created_by)
          VALUES (?, ?, ?, ?, 'attendance', ?, ?, ?, 'admin')
        `)
        .run(
          user.id,
          match.id,
          match.club_id,
          checkinId,
          pointsAwarded,
          multiplier,
          note
        );

      const createdRow = txDb
        .prepare(`SELECT scanned_at FROM checkins WHERE id = ?`)
        .get(checkinId) as { scanned_at: string };

      return {
        status: "checked_in" as const,
        checkinId,
        scannedAt: createdRow.scanned_at,
        pointsAwarded,
        multiplier,
        streak,
      };
    });

    const balance = getUserBalance(user.id);

    return NextResponse.json({
      ...result,
      balance,
      member: {
        id: user.id,
        fullName: user.full_name,
        phoneDisplay: formatPhoneDisplay(user.phone_normalized),
        cardCode: user.card_code,
      },
    });
  } catch (err) {
    console.error("Scan error:", err);
    return NextResponse.json(
      { status: "error", error: "Ошибка при обработке сканирования" },
      { status: 500 }
    );
  }
}
