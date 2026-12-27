import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";
import { getCurrentMember } from "@/lib/auth";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const { id } = await context.params;
  const matchId = Number(id);
  const body = await request.json().catch(() => ({}));
  const playerIndex = Number(body.playerIndex);

  if (!Number.isInteger(matchId) || !Number.isInteger(playerIndex) || playerIndex < 0) {
    return NextResponse.json({ error: "Выберите игрока" }, { status: 400 });
  }

  try {
    const result = await runInTransaction(async (client) => {
      const pollRes = await client.query<{
        id: number;
        candidates_json: string[];
        lineup_ready:boolean;
        is_open: boolean;
        points_reward: number;
        club_id: number;
        home_team: string;
        away_team: string;
        match_status: string;
      }>(
        `SELECT p.*, m.club_id, m.home_team, m.away_team, m.status AS match_status
         FROM motm_polls p
         JOIN matches m ON m.id = p.match_id
         WHERE p.match_id = $1
         FOR SHARE OF p`,
        [matchId]
      );
      const poll = pollRes.rows[0];
      if (!poll) throw new Error("NOT_FOUND");
      if (!poll.lineup_ready || poll.match_status !== "finished") throw new Error("NOT_STARTED");
      if (!poll.is_open) throw new Error("CLOSED");
      if ((body.playerName!==undefined && body.playerName!==poll.candidates_json[playerIndex]) || playerIndex >= poll.candidates_json.length) throw new Error("INVALID_PLAYER");

      const ex = await client.query(
        `SELECT id FROM motm_votes WHERE poll_id = $1 AND user_id = $2`,
        [poll.id, member.id]
      );
      if (ex.rows[0]) throw new Error("ALREADY_VOTED");

      const reward = Math.max(0, Number(poll.points_reward) || 0);
      await client.query(
        `INSERT INTO motm_votes (poll_id, user_id, player_index, points_awarded)
         VALUES ($1, $2, $3, $4)`,
        [poll.id, member.id, playerIndex, reward]
      );

      if (reward > 0) {
        const playerName = poll.candidates_json[playerIndex];
        await client.query(
          `INSERT INTO point_ledger (user_id, match_id, club_id, type, points, multiplier, note, created_by)
           VALUES ($1, $2, $3, 'motm', $4, 1, $5, 'system')`,
          [
            member.id,
            matchId,
            poll.club_id,
            reward,
            `Игрок матча: ${playerName} (${poll.home_team} — ${poll.away_team})`,
          ]
        );
      }

      return { ok: true, pointsAwarded: reward, playerIndex };
    });

    return NextResponse.json(result);
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "NOT_FOUND") {
      return NextResponse.json({ error: "Голосование не найдено" }, { status: 404 });
    }
    if (code === "NOT_STARTED") {
      return NextResponse.json(
        { error: "Голосование откроется после финального свистка" },
        { status: 403 }
      );
    }
    if (code === "CLOSED") {
      return NextResponse.json({ error: "Голосование закрыто" }, { status: 403 });
    }
    if (code === "ALREADY_VOTED") {
      return NextResponse.json({ error: "Вы уже голосовали за игрока матча" }, { status: 409 });
    }
    return NextResponse.json({ error: "Некорректный выбор игрока" }, { status: 400 });
  }
}
