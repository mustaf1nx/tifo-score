import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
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
  const db = getDb();

  // Mode 1: Enter / settle final score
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
      const summary = settleMatchScore(matchId, homeScore, awayScore, "admin");
      return NextResponse.json({ ok: true, summary });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Ошибка расчёта баллов" },
        { status: 400 }
      );
    }
  }

  // Mode 2: Toggle predictions lock or update status / kickoff time
  const match = db.prepare(`SELECT * FROM matches WHERE id = ?`).get(matchId);
  if (!match) {
    return NextResponse.json({ error: "Матч не найден" }, { status: 404 });
  }

  if (typeof body.predictionsLocked === "boolean") {
    db.prepare(`UPDATE matches SET predictions_locked = ? WHERE id = ?`).run(
      body.predictionsLocked ? 1 : 0,
      matchId
    );
  }

  if (
    body.status === "scheduled" ||
    body.status === "live" ||
    body.status === "finished"
  ) {
    db.prepare(`UPDATE matches SET status = ? WHERE id = ?`).run(
      body.status,
      matchId
    );
  }

  if (typeof body.kickoffAt === "string" && body.kickoffAt.trim()) {
    db.prepare(`UPDATE matches SET kickoff_at = ? WHERE id = ?`).run(
      body.kickoffAt.trim(),
      matchId
    );
  }

  return NextResponse.json({ ok: true });
}
