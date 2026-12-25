import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { updateScoringSettings } from "@/lib/scoring";

export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const patch: Record<string, number | boolean | string> = {};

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
        return NextResponse.json(
          { error: `Некорректное значение для ${key}` },
          { status: 400 }
        );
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
    patch.support_telegram = body.support_telegram.trim();
  }
  if (typeof body.telegram_chat_id === "string") {
    patch.telegram_chat_id = body.telegram_chat_id.trim();
  }

  const updated = await updateScoringSettings(patch);
  return NextResponse.json({ ok: true, settings: updated });
}
