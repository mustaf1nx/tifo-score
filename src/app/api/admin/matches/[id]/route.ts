import {canManage} from "@/lib/clubAccess";
import { invalidMapLink, validMapLink } from "@/lib/venue";
import { NextResponse } from "next/server";
import { query, queryOne, runInTransaction } from "@/lib/db";

import { syncMvp } from "@/lib/mvpSync";
import { settleMatchScore } from "@/lib/scoring";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await canManage("match",Number((await context.params).id)))) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const matchId = Number(id);
  if (!Number.isInteger(matchId) || matchId <= 0) {
    return NextResponse.json({ error: "Некорректный ID матча" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));

  if (body.action === "settle_score") {
    const homeScore = Number(body.homeScore);
    const awayScore = Number(body.awayScore);
    if (
      !Number.isInteger(homeScore) ||
      !Number.isInteger(awayScore) ||
      homeScore < 0 ||
      awayScore < 0 ||
      homeScore > 25 ||
      awayScore > 25
    ) {
      return NextResponse.json(
        { error: "Укажите корректный итоговый счёт (целые числа 0–25)" },
        { status: 400 }
      );
    }

    try {
      const summary = await settleMatchScore(matchId, homeScore, awayScore, "admin");
      await syncMvp(matchId).catch(() => console.warn("MVP refresh deferred", matchId));
      return NextResponse.json({ ok: true, summary });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Ошибка расчёта Tifo Coins" },
        { status: 400 }
      );
    }
  }

  const match = await queryOne<{ id: number }>(`SELECT id FROM matches WHERE id = $1`, [
    matchId,
  ]);
  if (!match) {
    return NextResponse.json({ error: "Матч не найден" }, { status: 404 });
  }

  const mapUrl = String(body.mapUrl ?? "").trim();
  if (mapUrl && !validMapLink(mapUrl)) {
    return NextResponse.json({ error: invalidMapLink }, { status: 400 });
  }

  if (typeof body.predictionsLocked === "boolean") {
    await query(`UPDATE matches SET predictions_locked = $1 WHERE id = $2`, [
      body.predictionsLocked,
      matchId,
    ]);
  }

  if (body.status === "scheduled" || body.status === "live" || body.status === "finished") {
    await query(`UPDATE matches SET status = $1 WHERE id = $2`, [body.status, matchId]);
  }

  if (typeof body.kickoffAt === "string" && body.kickoffAt.trim()) {
    await query(`UPDATE matches SET kickoff_at = $1 WHERE id = $2`, [
      body.kickoffAt.trim(),
      matchId,
    ]);
  }

  if (typeof body.homeTeam === "string" && body.homeTeam.trim()) {
    await query(`UPDATE matches SET home_team = $1 WHERE id = $2`, [
      body.homeTeam.trim().slice(0, 80),
      matchId,
    ]);
  }
  if (typeof body.awayTeam === "string" && body.awayTeam.trim()) {
    await query(`UPDATE matches SET away_team = $1 WHERE id = $2`, [
      body.awayTeam.trim().slice(0, 80),
      matchId,
    ]);
  }
  if (typeof body.tournament === "string") {
    await query(`UPDATE matches SET tournament = $1 WHERE id = $2`, [
      body.tournament.trim().slice(0, 100),
      matchId,
    ]);
  }
  if (typeof body.location === "string") {
    await query(`UPDATE matches SET location = $1, map_url = $2 WHERE id = $3`, [
      body.location.trim().slice(0, 140), mapUrl || null, matchId,
    ]);
  } else if (typeof body.mapUrl === "string") {
    await query(`UPDATE matches SET map_url = $1 WHERE id = $2`, [mapUrl || null, matchId]);
  }

  if (body.status === "finished") await syncMvp(matchId, false, new Date()).catch(() => console.warn("MVP refresh deferred", matchId));
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await canManage("match",Number((await context.params).id)))) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }
  const { id } = await context.params;
  const matchId = Number(id);
  if (!Number.isInteger(matchId) || matchId <= 0) {
    return NextResponse.json({ error: "Некорректный ID матча" }, { status: 400 });
  }
  return runInTransaction(async client => {
    const match = await client.query("SELECT status FROM matches WHERE id=$1 FOR UPDATE",[matchId]);
    if (!match.rowCount) return NextResponse.json({error:"Матч не найден"},{status:404});
    const history = await client.query(`
      SELECT 1 FROM predictions WHERE match_id=$1
      UNION ALL SELECT 1 FROM checkins WHERE match_id=$1
      UNION ALL SELECT 1 FROM match_rsvps WHERE match_id=$1
      UNION ALL SELECT 1 FROM match_draws WHERE match_id=$1
      UNION ALL SELECT 1 FROM point_ledger WHERE match_id=$1
      UNION ALL SELECT 1 FROM motm_votes v JOIN motm_polls p ON p.id=v.poll_id WHERE p.match_id=$1
      LIMIT 1`,[matchId]);
    if (history.rowCount || match.rows[0].status === "finished")
      return NextResponse.json({error:"Завершённые матчи и матчи с активностью сохраняются в истории."},{status:409});
    await client.query("DELETE FROM matches WHERE id=$1",[matchId]);
    return NextResponse.json({ok:true});
  });
}
