import { NextResponse } from "next/server";
import { queryOne, runInTransaction } from "@/lib/db";
import { computeEffectiveVipStatus, isAdminAuthenticated, VipStatus } from "@/lib/auth";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const paymentId = Number(id);
  if (!Number.isInteger(paymentId) || paymentId <= 0) {
    return NextResponse.json({ error: "Некорректный ID оплаты" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const decision = body.status === "rejected" ? "rejected" : "approved";

  try {
    const result = await runInTransaction(async (client) => {
      const payRes = await client.query<{
        id: number;
        user_id: number;
        amount_kzt: number;
        months: number;
        status: string;
      }>(`SELECT id, user_id, amount_kzt, months, status FROM vip_payments WHERE id = $1 FOR UPDATE`, [
        paymentId,
      ]);
      const pay = payRes.rows[0];
      if (!pay) throw new Error("NOT_FOUND");
      if (pay.status !== "pending") throw new Error("ALREADY_REVIEWED");

      await client.query(
        `UPDATE vip_payments
         SET status = $1, reviewed_at = NOW(), reviewed_by = 'admin'
         WHERE id = $2`,
        [decision, paymentId]
      );

      if (decision === "approved") {
        const userRes = await client.query<{
          id: number;
          vip_status: VipStatus;
          vip_expires_at: string | Date | null;
        }>(`SELECT id, vip_status, vip_expires_at FROM users WHERE id = $1`, [pay.user_id]);
        const u = userRes.rows[0];
        if (u) {
          const days = Math.max(1, pay.months * 30);
          const current = computeEffectiveVipStatus(u);
          if (current === "active" && u.vip_expires_at) {
            await client.query(
              `UPDATE users
               SET vip_status = 'active',
                   vip_expires_at = vip_expires_at + ($1 || ' days')::interval,
                   vip_paused_at = NULL,
                   vip_paused_remaining_days = 0
               WHERE id = $2`,
              [String(days), pay.user_id]
            );
          } else {
            await client.query(
              `UPDATE users
               SET vip_status = 'active',
                   vip_expires_at = NOW() + ($1 || ' days')::interval,
                   vip_paused_at = NULL,
                   vip_paused_remaining_days = 0
               WHERE id = $2`,
              [String(days), pay.user_id]
            );
          }
        }
      }

      return { ok: true, status: decision };
    });

    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "NOT_FOUND") {
      return NextResponse.json({ error: "Оплата не найдена" }, { status: 404 });
    }
    if (msg === "ALREADY_REVIEWED") {
      return NextResponse.json({ error: "Оплата уже обработана" }, { status: 409 });
    }
    console.error("VIP payment review error:", err);
    return NextResponse.json({ error: "Ошибка обработки оплаты" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }
  const { id } = await context.params;
  const row = await queryOne<{ id: number }>(
    `DELETE FROM vip_payments WHERE id = $1 RETURNING id`,
    [Number(id)]
  );
  if (!row) return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
