import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { computeEffectiveVipStatus, getCurrentMember } from "@/lib/auth";
import { getScoringSettings } from "@/lib/scoring";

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
