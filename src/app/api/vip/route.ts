import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentMember } from "@/lib/auth";
import { getScoringSettings } from "@/lib/scoring";

export async function POST(request: Request) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const comment = String(body.comment ?? "").trim().slice(0, 300);
  const settings = getScoringSettings();
  const db = getDb();

  db.prepare(`
    INSERT INTO vip_intents (user_id, price_kzt, comment)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      price_kzt = excluded.price_kzt,
      comment = CASE WHEN excluded.comment != '' THEN excluded.comment ELSE vip_intents.comment END
  `).run(member.id, settings.vip_price_kzt, comment);

  return NextResponse.json({
    ok: true,
    interested: true,
    priceKzt: settings.vip_price_kzt,
  });
}
