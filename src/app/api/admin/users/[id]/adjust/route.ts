import { canDebit, spentMessage } from "@/lib/guardBalance";
import { NextResponse } from "next/server";
import { queryOne, runInTransaction } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";
import { getUserBalance } from "@/lib/scoring";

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
      { error: "Укажите количество Tifo Coins от -1000 до 1000 (не 0)" },
      { status: 400 }
    );
  }
  if (note.length < 2) {
    return NextResponse.json({ error: "Укажите причину корректировки" }, { status: 400 });
  }

  const user = await queryOne<{ id: number }>(`SELECT id FROM users WHERE id = $1`, [
    userId,
  ]);
  if (!user) {
    return NextResponse.json({ error: "Участник не найден" }, { status: 404 });
  }

  let clubId: number | null = Number.isInteger(Number(body.clubId)) ? Number(body.clubId) : null;
  if (!clubId) {
    const first = await queryOne<{ club_id: number }>(
      `SELECT club_id FROM club_memberships WHERE user_id = $1 ORDER BY id LIMIT 1`,
      [userId]
    );
    clubId = first?.club_id ?? null;
  }

  const saved = await runInTransaction(async client => {
    if (!await canDebit(client,userId,-points)) return false;
    await client.query(
      `INSERT INTO point_ledger (user_id, club_id, type, points, note, created_by)
       VALUES ($1, $2, 'manual_adjustment', $3, $4, 'admin')`,
      [userId, clubId, Math.round(points * 100) / 100, note]
    );
    return true;
  });
  if (!saved) return NextResponse.json({error:spentMessage},{status:409});

  return NextResponse.json({ ok: true, balance: await getUserBalance(userId) });
}
