import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";
import { settleMatchScore } from "@/lib/scoring";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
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
      return NextResponse.json({ ok: true, summary });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Ошибка расчёта баллов" },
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

  return NextResponse.json({ ok: true });
}
