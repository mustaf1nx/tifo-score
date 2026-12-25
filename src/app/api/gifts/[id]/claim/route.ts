import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { getCurrentMember, isVipActive } from "@/lib/auth";
import { getUserBalance } from "@/lib/scoring";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const { id } = await context.params;
  const giftId = Number(id);
  if (!Number.isInteger(giftId) || giftId <= 0) {
    return NextResponse.json({ error: "Некорректный ID подарка" }, { status: 400 });
  }

  const gift = await queryOne<{
    id: number;
    title: string;
    points_required: number;
    requires_vip: boolean;
    is_active: boolean;
  }>(`SELECT id, title, points_required, requires_vip, is_active FROM gifts WHERE id = $1`, [
    giftId,
  ]);

  if (!gift || !gift.is_active) {
    return NextResponse.json({ error: "Подарок не найден" }, { status: 404 });
  }

  if (gift.requires_vip && !isVipActive(member)) {
    return NextResponse.json(
      { error: "Подарки и бонусы доступны только с активной VIP-подпиской" },
      { status: 403 }
    );
  }

  const balance = await getUserBalance(member.id);
  if (balance < gift.points_required) {
    return NextResponse.json(
      {
        error: `Недостаточно баллов: нужно ${gift.points_required}, у вас ${balance}`,
      },
      { status: 400 }
    );
  }

  const existing = await queryOne<{ id: number; status: string }>(
    `SELECT id, status FROM gift_redemptions
     WHERE user_id = $1 AND gift_id = $2 AND status != 'cancelled'`,
    [member.id, giftId]
  );

  if (existing) {
    return NextResponse.json(
      { error: "Вы уже запросили или получили этот подарок" },
      { status: 409 }
    );
  }

  const created = await queryOne<{ id: number }>(
    `INSERT INTO gift_redemptions (user_id, gift_id, status)
     VALUES ($1, $2, 'requested')
     RETURNING id`,
    [member.id, giftId]
  );

  return NextResponse.json({ ok: true, redemptionId: created!.id, status: "requested" });
}
