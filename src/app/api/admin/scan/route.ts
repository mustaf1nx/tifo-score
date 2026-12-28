import { NextResponse } from "next/server";
import { queryAll, queryOne, runInTransaction } from "@/lib/db";
import {
  computeEffectiveVipStatus,
  formatBirthDateIso,
  formatPhoneDisplay,
  getCurrentAdmin,
  normalizePhone,
  UserRecord,
} from "@/lib/auth";
import {
  getBirthdayWindowInfo,
  getScoringSettings,
  getUserBalance,
  getUserViewingStreak,
} from "@/lib/scoring";

export async function POST(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) {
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

    const match = await queryOne<{
      id: number;
      club_id: number;
      home_team: string;
      away_team: string;
      is_club_viewing: boolean;
    }>(`SELECT id, club_id, home_team, away_team, is_club_viewing FROM matches WHERE id = $1`, [
      matchId,
    ]);

    if (!match || (admin.role==="club" && match.club_id!==admin.club_id)) {
      return NextResponse.json(
        { status: "not_found", error: "Матч не найден" },
        { status: 404 }
      );
    }

    const upper = rawCode.toUpperCase();
    const numericCandidate = Number(rawCode.replace(/^TS-?/i, ""));
    const phoneCandidate = normalizePhone(rawCode);

    let user = await queryOne<UserRecord>(
      `SELECT * FROM users WHERE qr_token = $1 OR UPPER(card_code) = $2`,
      [rawCode, upper]
    );

    if (!user && Number.isInteger(numericCandidate) && numericCandidate > 0 && rawCode.length <= 8) {
      user = await queryOne<UserRecord>(
        `SELECT * FROM users WHERE card_number = $1`,
        [numericCandidate]
      );
    }

    if (!user && phoneCandidate.length >= 10) {
      user = await queryOne<UserRecord>(
        `SELECT * FROM users WHERE phone_normalized = $1`,
        [phoneCandidate]
      );
    }

    if (!user || (admin.role==="club" && !await queryOne("SELECT 1 FROM club_memberships WHERE user_id=$1 AND club_id=$2",[user.id,admin.club_id]))) {
      return NextResponse.json(
        { status: "not_found", error: `Участник по коду «${rawCode}» не найден` },
        { status: 404 }
      );
    }

    const settings = await getScoringSettings();
    const currentStreakBefore = match.is_club_viewing
      ? await getUserViewingStreak(user.id, match.club_id)
      : 0;

    const result = await runInTransaction(async (client) => {
      const current = await client.query(
        "SELECT status FROM matches WHERE id=$1 AND club_id=$2 FOR SHARE", [match.id, match.club_id]
      );
      if (!["scheduled", "live"].includes(current.rows[0]?.status)) return null;
      // Serialize duplicate scans from different doors.
      await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [user!.id]);
      const existingRes = await client.query<{ id: number; scanned_at: string | Date }>(
        `SELECT id, scanned_at FROM checkins
         WHERE user_id = $1 AND match_id = $2 AND cancelled_at IS NULL`,
        [user!.id, match.id]
      );

      if (existingRes.rows[0]) {
        return {
          status: "already_checked_in" as const,
          checkinId: existingRes.rows[0].id,
          scannedAt: new Date(existingRes.rows[0].scanned_at).toISOString(),
          pointsAwarded: 0,
          multiplier: 1,
          streak: currentStreakBefore,
        };
      }

      const insRes = await client.query<{ id: number; scanned_at: string | Date }>(
        `INSERT INTO checkins (user_id, match_id, scanned_by)
         VALUES ($1, $2, $3)
         RETURNING id, scanned_at`,
        [user!.id, match.id, admin.username]
      );
      const checkinId = insRes.rows[0].id;
      const streak = match.is_club_viewing ? currentStreakBefore + 1 : 0;

      let multiplier = 1;
      if (settings.streak_enabled && match.is_club_viewing) {
        if (streak >= 5) multiplier = settings.streak_5_multiplier;
        else if (streak >= 3) multiplier = settings.streak_3_multiplier;
      }

      const pointsAwarded =
        Math.round(settings.points_attendance * multiplier * 100) / 100;

      const note =
        multiplier > 1
          ? `Пришёл на просмотр (${match.home_team} — ${match.away_team}, серия ${streak}, ×${multiplier})`
          : `Пришёл на просмотр (${match.home_team} — ${match.away_team})`;

      await client.query(
        `INSERT INTO point_ledger (user_id, match_id, club_id, checkin_id, type, points, multiplier, note, created_by)
         VALUES ($1, $2, $3, $4, 'attendance', $5, $6, $7, 'admin')`,
        [user!.id, match.id, match.club_id, checkinId, pointsAwarded, multiplier, note]
      );

      // Referral bonus: on the invited friend's FIRST check-in, reward BOTH friend & referrer!
      let referralBonusAwarded = 0;
      if (
        user!.referred_by_user_id &&
        !user!.referral_rewarded &&
        settings.points_referral > 0
      ) {
        const refPts = settings.points_referral;
        await client.query(
          `UPDATE users SET referral_rewarded = TRUE WHERE id = $1`,
          [user!.id]
        );
        await client.query(
          `INSERT INTO point_ledger (user_id, match_id, club_id, type, points, multiplier, note, created_by)
           VALUES ($1, $2, $3, 'referral', $4, 1, $5, 'system')`,
          [
            user!.referred_by_user_id,
            match.id,
            match.club_id,
            refPts,
            `Бонус за приглашение друга: ${user!.full_name}`,
          ]
        );
        await client.query(
          `INSERT INTO point_ledger (user_id, match_id, club_id, type, points, multiplier, note, created_by)
           VALUES ($1, $2, $3, 'referral', $4, 1, 'Приветственный бонус по приглашению друга', 'system')`,
          [user!.id, match.id, match.club_id, refPts]
        );
        referralBonusAwarded = refPts;
      }

      return {
        status: "checked_in" as const,
        checkinId,
        scannedAt: new Date(insRes.rows[0].scanned_at).toISOString(),
        pointsAwarded,
        referralBonusAwarded,
        multiplier,
        streak,
      };
    });

    if (!result) return NextResponse.json(
      { status: "closed", error: "Матч завершён или недоступен. Выберите другой матч." }, { status: 409 }
    );
    if(admin.role==="club"){
      return NextResponse.json({...result,member:{id:user.id,fullName:user.full_name,cardCode:user.card_code,pendingGifts:[]}});
    }
    const [balance, pendingGifts] = await Promise.all([
      getUserBalance(user.id),
      queryAll<{ id: number; title: string; image_emoji: string }>(
        `SELECT r.id, g.title, g.image_emoji
         FROM gift_redemptions r
         JOIN gifts g ON g.id = r.gift_id
         WHERE r.user_id = $1 AND r.status = 'requested'
         ORDER BY r.id ASC`,
        [user.id]
      ),
    ]);

    const bInfo = getBirthdayWindowInfo(formatBirthDateIso(user.birth_date));

    return NextResponse.json({
      ...result,
      balance,
      member: {
        id: user.id,
        fullName: user.full_name,
        phoneDisplay: formatPhoneDisplay(user.phone_normalized),
        cardCode: user.card_code,
        vipStatus: computeEffectiveVipStatus(user),
        isBirthdayWindow: bInfo.isBirthdayWindow,
        pendingGifts: pendingGifts.map((g) => ({
          redemptionId: g.id,
          title: g.title,
          emoji: g.image_emoji,
        })),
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
