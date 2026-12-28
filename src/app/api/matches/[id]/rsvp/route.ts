import { NextResponse } from "next/server";
import { query, queryOne, runInTransaction } from "@/lib/db";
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
  if (!Number.isInteger(matchId) || matchId <= 0) {
    return NextResponse.json({ error: "Некорректный ID матча" }, { status: 400 });
  }

  const match = await queryOne<{ id: number; status: string }>(
    `SELECT id, status FROM matches WHERE id = $1`,
    [matchId]
  );
  if (!match) {
    return NextResponse.json({ error: "Матч не найден" }, { status: 404 });
  }

  const intent = new URL(request.url).searchParams.get("going");
  if (intent !== null && intent !== "true" && intent !== "false") {
    return NextResponse.json({ error: "Некорректный статус участия" }, { status: 400 });
  }
  // Older clients send no intent. New clients can safely retry the same action.
  const going = intent === null
    ? !(await queryOne("SELECT id FROM match_rsvps WHERE user_id=$1 AND match_id=$2", [member.id, matchId]))
    : intent === "true";
  if (!going) {
    await query("DELETE FROM match_rsvps WHERE user_id=$1 AND match_id=$2", [member.id, matchId]);
  } else {
    const join = new URL(request.url).searchParams.get("join") === "true";
    const issue = await runInTransaction(async client => {
      const game = (await client.query("SELECT club_id,status FROM matches WHERE id=$1 FOR SHARE",[matchId])).rows[0];
      if (!game || game.status==="finished") return "Матч уже завершён";
      if (join) await client.query(
        "INSERT INTO club_memberships(user_id,club_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [member.id,game.club_id]
      );
      const membership = await client.query(
        "SELECT id FROM club_memberships WHERE user_id=$1 AND club_id=$2 FOR SHARE", [member.id,game.club_id]
      );
      if (!membership.rowCount) return "Сначала вступите в сообщество";
      await client.query(
        "INSERT INTO match_rsvps(user_id,match_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [member.id,matchId]
      );
    });
    if (issue) return NextResponse.json({error:issue}, {status:409});
  }

  const cntRow = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM match_rsvps WHERE match_id = $1`,
    [matchId]
  );

  return NextResponse.json({ ok: true, matchId, going, rsvpCount: cntRow?.cnt ?? 0 });
}
