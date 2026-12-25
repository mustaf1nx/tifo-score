import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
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

  const row = await queryOne<{
    id: number;
    checkin_id: number | null;
    voided_at: string | Date | null;
  }>(`SELECT id, checkin_id, voided_at FROM point_ledger WHERE id = $1`, [ledgerId]);

  if (!row) {
    return NextResponse.json({ error: "Запись начисления не найдена" }, { status: 404 });
  }

  if (!row.voided_at) {
    await query(
      `UPDATE point_ledger
       SET voided_at = NOW(), voided_by = 'admin', void_reason = $1
       WHERE id = $2`,
      [reason, ledgerId]
    );

    if (row.checkin_id) {
      await query(
        `UPDATE checkins
         SET cancelled_at = NOW(), cancelled_by = 'admin', cancel_reason = $1
         WHERE id = $2 AND cancelled_at IS NULL`,
        [reason, row.checkin_id]
      );
    }
  }

  return NextResponse.json({ ok: true });
}
