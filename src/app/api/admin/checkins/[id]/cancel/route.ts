import {canManage} from "@/lib/clubAccess";
import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";


export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await canManage("checkin",Number((await context.params).id)))) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const checkinId = Number(id);
  if (!Number.isInteger(checkinId) || checkinId <= 0) {
    return NextResponse.json({ error: "Некорректный ID отметки" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const reason = String(body.reason ?? "Отменено администратором").trim();

  const updated = await runInTransaction(async (client) => {
    const existingRes = await client.query<{ id: number; cancelled_at: string | Date | null }>(
      `SELECT id, cancelled_at FROM checkins WHERE id = $1`,
      [checkinId]
    );
    const existing = existingRes.rows[0];
    if (!existing) return null;
    if (existing.cancelled_at) return { alreadyCancelled: true };

    await client.query(
      `UPDATE checkins
       SET cancelled_at = NOW(), cancelled_by = 'admin', cancel_reason = $1
       WHERE id = $2`,
      [reason, checkinId]
    );

    await client.query(
      `UPDATE point_ledger
       SET voided_at = NOW(), voided_by = 'admin', void_reason = $1
       WHERE checkin_id = $2 AND voided_at IS NULL`,
      [reason, checkinId]
    );

    return { alreadyCancelled: false };
  });

  if (!updated) {
    return NextResponse.json({ error: "Отметка не найдена" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, ...updated });
}
