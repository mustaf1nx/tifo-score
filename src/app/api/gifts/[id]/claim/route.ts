import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";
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

  const balance = await getUserBalance(member.id);

  try {
    const result = await runInTransaction(async (client) => {
      const gRes = await client.query<{
        id: number;
        points_required: number;
        requires_vip: boolean;
        is_active: boolean;
        stock_qty: number | null;
      }>(
        `SELECT id, points_required, requires_vip, is_active, stock_qty
         FROM gifts WHERE id = $1 FOR UPDATE`,
        [giftId]
      );
      const gift = gRes.rows[0];
      if (!gift || !gift.is_active) throw new Error("NOT_FOUND");
      if (gift.requires_vip && !isVipActive(member)) throw new Error("VIP_REQUIRED");
      if (balance < gift.points_required) throw new Error("LOW_BALANCE");
      if (gift.stock_qty !== null && gift.stock_qty <= 0) throw new Error("OUT_OF_STOCK");

      const exRes = await client.query(
        `SELECT id FROM gift_redemptions
         WHERE user_id = $1 AND gift_id = $2 AND status != 'cancelled'`,
        [member.id, giftId]
      );
      if (exRes.rows[0]) throw new Error("ALREADY_CLAIMED");

      if (gift.stock_qty !== null) {
        await client.query(`UPDATE gifts SET stock_qty = stock_qty - 1 WHERE id = $1`, [
          giftId,
        ]);
      }

      const ins = await client.query<{ id: number }>(
        `INSERT INTO gift_redemptions (user_id, gift_id, status)
         VALUES ($1, $2, 'requested')
         RETURNING id`,
        [member.id, giftId]
      );
      return { ok: true, redemptionId: ins.rows[0].id, status: "requested" };
    });

    return NextResponse.json(result);
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "NOT_FOUND") {
      return NextResponse.json({ error: "Подарок не найден" }, { status: 404 });
    }
    if (code === "VIP_REQUIRED") {
      return NextResponse.json(
        { error: "Подарки и бонусы доступны только с активной VIP-подпиской" },
        { status: 403 }
      );
    }
    if (code === "LOW_BALANCE") {
      return NextResponse.json({ error: "Недостаточно баллов для этого подарка" }, { status: 400 });
    }
    if (code === "OUT_OF_STOCK") {
      return NextResponse.json({ error: "Этот подарок временно закончился на складе" }, { status: 409 });
    }
    if (code === "ALREADY_CLAIMED") {
      return NextResponse.json(
        { error: "Вы уже запросили или получили этот подарок" },
        { status: 409 }
      );
    }
    console.error("Gift claim error:", err);
    return NextResponse.json({ error: "Ошибка запроса подарка" }, { status: 500 });
  }
}
