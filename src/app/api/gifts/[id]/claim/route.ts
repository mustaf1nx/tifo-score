import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";
import { getCurrentMember, isVipActive } from "@/lib/auth";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const { id } = await context.params;
  const giftId = Number(id);
  const body = await request.json().catch(() => null);
  if (!Number.isInteger(giftId) || giftId <= 0) {
    return NextResponse.json({ error: "Некорректный ID подарка" }, { status: 400 });
  }

  try {
    const result = await runInTransaction(async (client) => {
      // Serialize spending across all gifts for the same fan.
      await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [member.id]);
      const gRes = await client.query<{
        id: number;
        title: string;
        points_required: number;
        requires_vip: boolean;
        is_active: boolean;
        stock_qty: number | null;
      }>(
        `SELECT id, title, points_required, requires_vip, is_active, stock_qty
         FROM gifts WHERE id = $1 FOR UPDATE`,
        [giftId],
      );
      const gift = gRes.rows[0];
      if (!gift || !gift.is_active) throw new Error("NOT_FOUND");
      if (gift.stock_qty !== null && gift.stock_qty <= 0)
        return NextResponse.json(
          {
            code: "OUT_OF_STOCK",
            error: /сертификат/i.test(gift.title) ? "Сертификаты закончились" : "Подарки закончились",
          },
          { status: 409 },
        );
      if (gift.points_required !== body?.expectedPrice)
        return NextResponse.json(
          { error: "Проверьте цену подарка и подтвердите обмен ещё раз" },
          { status: 409 },
        );
      if (gift.requires_vip && !isVipActive(member)) throw new Error("VIP_REQUIRED");

      const exRes = await client.query(
        `SELECT id FROM gift_redemptions
         WHERE user_id = $1 AND gift_id = $2 AND status != 'cancelled'`,
        [member.id, giftId],
      );
      if (exRes.rows[0]) throw new Error("ALREADY_CLAIMED");

      const {
        rows: [{ balance }],
      } = await client.query(
        "SELECT COALESCE(SUM(points),0) AS balance FROM point_ledger WHERE user_id=$1 AND voided_at IS NULL",
        [member.id],
      );
      if (Math.round(balance * 100) / 100 < gift.points_required) throw new Error("LOW_BALANCE");
      if (gift.stock_qty !== null) {
        await client.query(`UPDATE gifts SET stock_qty = stock_qty - 1 WHERE id = $1`, [giftId]);
      }

      const ins = await client.query<{ id: number }>(
        `INSERT INTO gift_redemptions (user_id, gift_id, status,charged_coins,stock_reserved)
         VALUES ($1, $2, 'requested',$3,$4)
         RETURNING id`,
        [member.id, giftId, gift.points_required, gift.stock_qty !== null],
      );
      if (gift.points_required > 0)
        await client.query(
          "INSERT INTO point_ledger(user_id,type,points,redemption_id,note) VALUES($1,'gift_purchase',$2,$3,$4)",
          [member.id, -gift.points_required, ins.rows[0].id, "Обмен · " + gift.title],
        );
      return NextResponse.json({
        ok: true,
        redemptionId: ins.rows[0].id,
        status: "requested",
        chargedCoins: gift.points_required,
      });
    });

    return result;
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "NOT_FOUND") {
      return NextResponse.json({ error: "Подарок не найден" }, { status: 404 });
    }
    if (code === "VIP_REQUIRED") {
      return NextResponse.json(
        { error: "Подарки и бонусы доступны только с активной VIP-подпиской" },
        { status: 403 },
      );
    }
    if (code === "LOW_BALANCE") {
      return NextResponse.json({ error: "Недостаточно Tifo Coins для этого подарка" }, { status: 400 });
    }

    if (code === "ALREADY_CLAIMED") {
      return NextResponse.json({ error: "Вы уже запросили или получили этот подарок" }, { status: 409 });
    }
    console.error("Gift claim error:", err);
    return NextResponse.json({ error: "Ошибка запроса подарка" }, { status: 500 });
  }
}
