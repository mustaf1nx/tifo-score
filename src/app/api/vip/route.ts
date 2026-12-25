import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { computeEffectiveVipStatus, getCurrentMember } from "@/lib/auth";
import { getScoringSettings } from "@/lib/scoring";
import { sendTelegramAlert } from "@/lib/telegram";

export async function POST(request: Request) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const action = String(body.action ?? "intent");
  const settings = await getScoringSettings();

  if (action === "pause") {
    const status = computeEffectiveVipStatus(member);
    if (status !== "active" || !member.vip_expires_at) {
      return NextResponse.json(
        { error: "Пауза доступна только при активной VIP-подписке" },
        { status: 400 }
      );
    }
    const remainingMs = new Date(member.vip_expires_at).getTime() - Date.now();
    const remainingDays = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
    await query(
      `UPDATE users
       SET vip_status = 'paused', vip_paused_at = NOW(), vip_paused_remaining_days = $1
       WHERE id = $2`,
      [remainingDays, member.id]
    );
    return NextResponse.json({ ok: true, vipStatus: "paused", remainingDays });
  }

  if (action === "resume") {
    if (member.vip_status !== "paused") {
      return NextResponse.json(
        { error: "Подписка не находится на паузе" },
        { status: 400 }
      );
    }
    const days = Math.max(1, member.vip_paused_remaining_days || 1);
    await query(
      `UPDATE users
       SET vip_status = 'active',
           vip_expires_at = NOW() + ($1 || ' days')::interval,
           vip_paused_at = NULL,
           vip_paused_remaining_days = 0
       WHERE id = $2`,
      [String(days), member.id]
    );
    return NextResponse.json({ ok: true, vipStatus: "active", resumedDays: days });
  }

  if (action === "submit_payment") {
    const months = Math.max(1, Math.min(12, Number(body.months) || 1));
    const method = body.method === "cash" ? "cash" : "kaspi";
    const referenceNote = String(body.referenceNote ?? "").trim().slice(0, 200);
    const amountKzt = settings.vip_price_kzt * months;

    const existingPending = await queryOne<{ id: number }>(
      `SELECT id FROM vip_payments WHERE user_id = $1 AND status = 'pending'`,
      [member.id]
    );
    if (existingPending) {
      return NextResponse.json(
        { error: "У вас уже есть заявка об оплате на проверке у администратора" },
        { status: 409 }
      );
    }

    const created = await queryOne<{ id: number }>(
      `INSERT INTO vip_payments (user_id, amount_kzt, months, method, status, reference_note)
       VALUES ($1, $2, $3, $4, 'pending', $5)
       RETURNING id`,
      [member.id, amountKzt, months, method, referenceNote]
    );

    await query(
      `INSERT INTO vip_intents (user_id, price_kzt, comment)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO NOTHING`,
      [member.id, settings.vip_price_kzt, referenceNote || "Отправлена оплата VIP"]
    );

    void sendTelegramAlert(
      `💳 <b>Новая оплата VIP</b>\nУчастник: ${member.full_name} (${member.card_code || "без карты"})\nСумма: <b>${amountKzt.toLocaleString("ru-RU")} ₸</b> (${months} мес.)\n${referenceNote ? `Комментарий: ${referenceNote}` : ""}`
    );

    return NextResponse.json({
      ok: true,
      paymentId: created!.id,
      amountKzt,
      status: "pending",
    });
  }

  // Default: record VIP demand intent ("Хочу в VIP")
  const comment = String(body.comment ?? "").trim().slice(0, 300);
  await query(
    `INSERT INTO vip_intents (user_id, price_kzt, comment)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET
       price_kzt = EXCLUDED.price_kzt,
       comment = CASE WHEN EXCLUDED.comment != '' THEN EXCLUDED.comment ELSE vip_intents.comment END`,
    [member.id, settings.vip_price_kzt, comment]
  );

  return NextResponse.json({
    ok: true,
    interested: true,
    priceKzt: settings.vip_price_kzt,
  });
}
