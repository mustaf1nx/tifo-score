import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";
import { getCurrentMember } from "@/lib/auth";
import { isPredictionOpen } from "@/lib/scoring";

export async function POST(request: Request) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const matchId = Number(body.matchId);
    const homeScore = Number(body.homeScore);
    const awayScore = Number(body.awayScore);

    if (
      !Number.isInteger(matchId) ||
      !Number.isInteger(homeScore) ||
      !Number.isInteger(awayScore) ||
      homeScore < 0 ||
      homeScore > 25 ||
      awayScore < 0 ||
      awayScore > 25
    ) {
      return NextResponse.json(
        { error: "Укажите корректный счёт от 0 до 25" },
        { status: 400 }
      );
    }

    return await runInTransaction(async client => {
      const match = (await client.query<{
        id: number;
        club_id: number;
        kickoff_at: string | Date;
        status: string;
        predictions_locked: boolean;
      }>(`SELECT id, club_id, kickoff_at, status, predictions_locked FROM matches WHERE id = $1 FOR SHARE`, [
        matchId,
      ])).rows[0];

      if (!match) {
        return NextResponse.json({ error: "Матч не найден" }, { status: 404 });
      }

      const isMember = (await client.query<{ ok: number }>(
        `SELECT 1 AS ok FROM club_memberships WHERE user_id = $1 AND club_id = $2`,
        [member.id, match.club_id]
      )).rows[0];

      if (!isMember) {
        return NextResponse.json(
          { error: "Вступите в сообщество этого матча, чтобы оставить прогноз" },
          { status: 403 }
        );
      }

      if (!isPredictionOpen(match)) {
        return NextResponse.json(
          { error: "Матч уже начался — прогноз больше нельзя поставить или изменить" },
          { status: 403 }
        );
      }

      await client.query(
        `INSERT INTO predictions (user_id, match_id, home_score, away_score, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (user_id, match_id) DO UPDATE SET
           home_score = EXCLUDED.home_score,
           away_score = EXCLUDED.away_score,
           updated_at = NOW()`,
        [member.id, matchId, homeScore, awayScore]
      );

      return NextResponse.json({ ok: true, matchId, homeScore, awayScore });
    });
  } catch (err) {
    console.error("Prediction error:", err);
    return NextResponse.json(
      { error: "Не удалось сохранить прогноз" },
      { status: 500 }
    );
  }
}
