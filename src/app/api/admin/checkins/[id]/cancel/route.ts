import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const checkinId = Number(id);
  if (!Number.isInteger(checkinId) || checkinId <= 0) {
    return NextResponse.json({ error: "Некорректный ID отметки" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const reason = String(body.reason ?? "Отменено администратором").trim();

  const updated = runInTransaction((db) => {
    const existing = db
      .prepare(`SELECT id, cancelled_at FROM checkins WHERE id = ?`)
      .get(checkinId) as { id: number; cancelled_at: string | null } | undefined;

    if (!existing) return null;
    if (existing.cancelled_at) return { alreadyCancelled: true };

    db.prepare(`
      UPDATE checkins
      SET cancelled_at = datetime('now'), cancelled_by = 'admin', cancel_reason = ?
      WHERE id = ?
    `).run(reason, checkinId);

    db.prepare(`
      UPDATE point_ledger
      SET voided_at = datetime('now'), voided_by = 'admin', void_reason = ?
      WHERE checkin_id = ? AND voided_at IS NULL
    `).run(reason, checkinId);

    return { alreadyCancelled: false };
  });

  if (!updated) {
    return NextResponse.json({ error: "Отметка не найдена" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, ...updated });
}
