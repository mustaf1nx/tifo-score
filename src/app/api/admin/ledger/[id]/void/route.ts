import { canDebit, spentMessage } from "@/lib/guardBalance";
import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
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

  return runInTransaction(async client => {
    const row = (await client.query<{
      id: number;
      type: string; user_id: number; points: number;
      checkin_id: number | null;
      voided_at: string | Date | null;
    }>(`SELECT id, user_id, points, type, checkin_id, voided_at FROM point_ledger WHERE id = $1`, [ledgerId])).rows[0];

    if (!row) {
      return NextResponse.json({ error: "Запись начисления не найдена" }, { status: 404 });
    }

    if (row.type === "gift_purchase" || row.type === "gift_refund")
      return NextResponse.json(
        { error: "Обмен можно отменить только в разделе подарков" },
        { status: 409 },
      );
    if (!row.voided_at) {
      if (row.checkin_id) await client.query("SELECT id FROM checkins WHERE id=$1 FOR UPDATE",[row.checkin_id]);
      if (!await canDebit(client, row.user_id, Number(row.points))) return NextResponse.json({error:spentMessage}, {status:409});
      await client.query(
        `UPDATE point_ledger
         SET voided_at = NOW(), voided_by = 'admin', void_reason = $1
         WHERE id = $2 AND voided_at IS NULL`,
        [reason, ledgerId],
      );

      if (row.checkin_id) {
        await client.query(
          `UPDATE checkins
           SET cancelled_at = NOW(), cancelled_by = 'admin', cancel_reason = $1
           WHERE id = $2 AND cancelled_at IS NULL`,
          [reason, row.checkin_id],
        );
      }
    }

    return NextResponse.json({ ok: true });
  });
}
