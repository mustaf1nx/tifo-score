import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { computeEffectiveVipStatus, isAdminAuthenticated, VipStatus } from "@/lib/auth";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const userId = Number(id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Некорректный ID участника" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const action = String(body.action ?? "activate");
  const days = Math.max(1, Math.min(365, Number(body.days) || 30));

  const user = await queryOne<{
    id: number;
    vip_status: VipStatus;
    vip_expires_at: string | Date | null;
    vip_paused_remaining_days: number;
  }>(
    `SELECT id, vip_status, vip_expires_at, vip_paused_remaining_days FROM users WHERE id = $1`,
    [userId]
  );

  if (!user) {
    return NextResponse.json({ error: "Участник не найден" }, { status: 404 });
  }

  if (action === "activate" || action === "extend") {
    const currentStatus = computeEffectiveVipStatus(user);
    if (currentStatus === "active" && user.vip_expires_at) {
      await query(
        `UPDATE users
         SET vip_status = 'active',
             vip_expires_at = vip_expires_at + ($1 || ' days')::interval,
             vip_paused_at = NULL,
             vip_paused_remaining_days = 0
         WHERE id = $2`,
        [String(days), userId]
      );
    } else {
      await query(
        `UPDATE users
         SET vip_status = 'active',
             vip_expires_at = NOW() + ($1 || ' days')::interval,
             vip_paused_at = NULL,
             vip_paused_remaining_days = 0
         WHERE id = $2`,
        [String(days), userId]
      );
    }
    return NextResponse.json({ ok: true, vipStatus: "active" });
  }

  if (action === "pause") {
    const remainingMs = user.vip_expires_at
      ? new Date(user.vip_expires_at).getTime() - Date.now()
      : 0;
    const remainingDays = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
    await query(
      `UPDATE users
       SET vip_status = 'paused', vip_paused_at = NOW(), vip_paused_remaining_days = $1
       WHERE id = $2`,
      [remainingDays, userId]
    );
    return NextResponse.json({ ok: true, vipStatus: "paused", remainingDays });
  }

  if (action === "resume") {
    const rem = Math.max(1, user.vip_paused_remaining_days || 30);
    await query(
      `UPDATE users
       SET vip_status = 'active',
           vip_expires_at = NOW() + ($1 || ' days')::interval,
           vip_paused_at = NULL,
           vip_paused_remaining_days = 0
       WHERE id = $2`,
      [String(rem), userId]
    );
    return NextResponse.json({ ok: true, vipStatus: "active" });
  }

  if (action === "cancel") {
    await query(
      `UPDATE users
       SET vip_status = 'none', vip_expires_at = NULL, vip_paused_at = NULL, vip_paused_remaining_days = 0
       WHERE id = $1`,
      [userId]
    );
    return NextResponse.json({ ok: true, vipStatus: "none" });
  }

  return NextResponse.json({ error: "Неизвестное действие" }, { status: 400 });
}
