import { supportLink } from "@/lib/support";
import { achievementDefaults } from "@/lib/achievements";
import type { ScoringSettings } from "@/lib/scoring";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { updateScoringSettings } from "@/lib/scoring";

export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const patch: Partial<ScoringSettings> = {};
  if (body.achievement_rewards !== undefined) {
    const rewards: Record<string, number> = {};
    for (const id of Object.keys(achievementDefaults)) {
      const n = body.achievement_rewards?.[id];
      if (!Number.isSafeInteger(n) || n < 0 || n > 2147483647)
        return NextResponse.json(
          { error: "Укажите целое число монет от 0 до 2147483647" },
          { status: 400 },
        );
      rewards[id] = n;
    }
    patch.achievement_rewards = rewards;
  }

  for (const key of [
    "points_attendance",
    "points_outcome",
    "points_exact_score",
    "points_birthday",
    "points_referral",
    "vip_price_kzt",
    "streak_3_multiplier",
    "streak_5_multiplier",
  ] as const) {
    if (body[key] !== undefined) {
      const val = Number(body[key]);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json({ error: `Некорректное значение для ${key}` }, { status: 400 });
      }
      patch[key] = val;
    }
  }

  if (typeof body.streak_enabled === "boolean") {
    patch.streak_enabled = body.streak_enabled;
  }
  if (typeof body.kaspi_pay_url === "string") {
    patch.kaspi_pay_url = body.kaspi_pay_url.trim();
  }
  if (typeof body.kaspi_phone === "string") {
    patch.kaspi_phone = body.kaspi_phone.trim();
  }
  if (typeof body.support_telegram === "string") {
    const contact = body.support_telegram.trim();
    if (contact && (contact.length > 100 || !supportLink(contact))) {
      return NextResponse.json({error: "Укажи @имя в Telegram или номер WhatsApp с кодом страны"}, {status: 400});
    }
    patch.support_telegram = contact;
  }
  if (typeof body.telegram_chat_id === "string") {
    patch.telegram_chat_id = body.telegram_chat_id.trim();
  }

  const updated = await updateScoringSettings(patch);
  return NextResponse.json({ ok: true, settings: updated });
}
