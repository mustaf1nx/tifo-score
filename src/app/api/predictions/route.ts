import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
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

    const db = getDb();
    const match = db
      .prepare(`SELECT * FROM matches WHERE id = ?`)
      .get(matchId) as
      | {
          id: number;
          club_id: number;
          kickoff_at: string;
          status: string;
          predictions_locked: number;
        }
      | undefined;

    if (!match) {
      return NextResponse.json({ error: "Матч не найден" }, { status: 404 });
    }

    // Rule from TZ: "Прогноз могут ставить все, даже те, кто не пришёл на матч, но состоит в клубе."
    const isMember = db
      .prepare(
        `SELECT 1 FROM club_memberships WHERE user_id = ? AND club_id = ?`
      )
      .get(member.id, match.club_id);

    if (!isMember) {
      return NextResponse.json(
        { error: "Вступите в сообщество этого матча, чтобы оставить прогноз" },
        { status: 403 }
      );
    }

    // Rule from TZ: "После начала матча прогноз нельзя поставить или изменить"
    if (!isPredictionOpen(match)) {
      return NextResponse.json(
        { error: "Матч уже начался — прогноз больше нельзя поставить или изменить" },
        { status: 403 }
      );
    }

    db.prepare(`
      INSERT INTO predictions (user_id, match_id, home_score, away_score, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id, match_id) DO UPDATE SET
        home_score = excluded.home_score,
        away_score = excluded.away_score,
        updated_at = datetime('now')
    `).run(member.id, matchId, homeScore, awayScore);

    return NextResponse.json({
      ok: true,
      matchId,
      homeScore,
      awayScore,
    });
  } catch (err) {
    console.error("Prediction error:", err);
    return NextResponse.json(
      { error: "Не удалось сохранить прогноз" },
      { status: 500 }
    );
  }
}
