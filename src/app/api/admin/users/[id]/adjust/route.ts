import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";
import { getUserBalance } from "@/lib/scoring";

/** Manual bonus / penalty, recorded in the ledger (type = manual_adjustment). */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const userId = Number(id);
  const body = await request.json().catch(() => ({}));
  const points = Number(body.points);
  const note = String(body.note ?? "").trim().slice(0, 200);

  if (!Number.isInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Некорректный ID участника" }, { status: 400 });
  }
  if (!Number.isFinite(points) || points === 0 || Math.abs(points) > 1000) {
    return NextResponse.json(
      { error: "Укажите количество баллов от -1000 до 1000 (не 0)" },
      { status: 400 }
    );
  }
  if (note.length < 2) {
    return NextResponse.json({ error: "Укажите причину корректировки" }, { status: 400 });
  }

  const db = getDb();
  const user = db.prepare(`SELECT id FROM users WHERE id = ?`).get(userId);
  if (!user) {
    return NextResponse.json({ error: "Участник не найден" }, { status: 404 });
  }

  // Attribute to the selected club (or the fan's first club) so it shows in club ratings
  let clubId: number | null = Number.isInteger(Number(body.clubId)) ? Number(body.clubId) : null;
  if (!clubId) {
    const first = db
      .prepare(`SELECT club_id FROM club_memberships WHERE user_id = ? ORDER BY id LIMIT 1`)
      .get(userId) as { club_id: number } | undefined;
    clubId = first?.club_id ?? null;
  }

  db.prepare(`
    INSERT INTO point_ledger (user_id, club_id, type, points, note, created_by)
    VALUES (?, ?, 'manual_adjustment', ?, ?, 'admin')
  `).run(userId, clubId, Math.round(points * 100) / 100, note);

  return NextResponse.json({ ok: true, balance: getUserBalance(userId) });
}
