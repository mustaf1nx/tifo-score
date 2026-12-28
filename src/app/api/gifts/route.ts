import { NextResponse } from "next/server";
import { queryAll } from "@/lib/db";
import { getCurrentMember, isVipActive } from "@/lib/auth";
import { getUserBalance } from "@/lib/scoring";

export async function GET() {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const [balance, gifts, redemptions] = await Promise.all([
    getUserBalance(member.id),
    queryAll<{
      id: number;
      title: string;
      description: string;
      points_required: number;
      image_emoji: string;
      requires_vip: boolean;
      stock_qty: number | null;
      sort_order: number;
    }>(
      `SELECT id, title, description, points_required, image_emoji, requires_vip, stock_qty, sort_order
       FROM gifts
       WHERE is_active = TRUE
       ORDER BY points_required ASC, sort_order ASC, id ASC`
    ),
    queryAll<{
      id: number;
      gift_id: number;
      charged_coins:number|null;
      status: string;
      requested_at: string | Date;
      issued_at: string | Date | null;
    }>(
      `SELECT id, gift_id, charged_coins, status, requested_at, issued_at
       FROM gift_redemptions
       WHERE user_id = $1 AND status != 'cancelled'`,
      [member.id]
    ),
  ]);

  const vipActive = isVipActive(member);
  const redMap = new Map(redemptions.map((r) => [r.gift_id, r]));

  return NextResponse.json({
    balance,
    vipActive,
    gifts: gifts.map((g) => {
      const red = redMap.get(g.id);
      const reachedPoints = balance >= g.points_required;
      const outOfStock = g.stock_qty !== null && g.stock_qty <= 0;
      const canClaim = !red && !outOfStock && reachedPoints && (!g.requires_vip || vipActive);
      return {
        id: g.id,
        title: g.title,
        description: g.description,
        pointsRequired: red?.charged_coins??g.points_required,
        emoji: g.image_emoji,
        requiresVip: g.requires_vip,
        stockQty: g.stock_qty,
        outOfStock,
        reachedPoints,
        canClaim,
        redemption: red
          ? {
              id: red.id,
              status: red.status,
              requestedAt: new Date(red.requested_at).toISOString(),
              issuedAt: red.issued_at ? new Date(red.issued_at).toISOString() : null,
            }
          : null,
      };
    }),
  });
}
