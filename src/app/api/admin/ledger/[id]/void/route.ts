import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const ledgerId = Number(id);
  if (!Number.isInteger(ledgerId) || ledgerId <= 0) {
    return NextResponse.json({ error: "Некорректный ID начисления" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const reason = String(body.reason ?? "Отменено администратором").trim();

  const db = getDb();
  const row = db
    .prepare(`SELECT id, checkin_id, voided_at FROM point_ledger WHERE id = ?`)
    .get(ledgerId) as
    | { id: number; checkin_id: number | null; voided_at: string | null }
    | undefined;

  if (!row) {
    return NextResponse.json({ error: "Запись начисления не найдена" }, { status: 404 });
  }

  if (!row.voided_at) {
    db.prepare(`
      UPDATE point_ledger
      SET voided_at = datetime('now'), voided_by = 'admin', void_reason = ?
      WHERE id = ?
    `).run(reason, ledgerId);

    if (row.checkin_id) {
      db.prepare(`
        UPDATE checkins
        SET cancelled_at = datetime('now'), cancelled_by = 'admin', cancel_reason = ?
        WHERE id = ? AND cancelled_at IS NULL
      `).run(reason, row.checkin_id);
    }
  }

  return NextResponse.json({ ok: true });
}
