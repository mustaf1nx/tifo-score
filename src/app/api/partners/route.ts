import { NextResponse } from "next/server";
import { queryAll } from "@/lib/db";
import { getCurrentMember, isVipActive } from "@/lib/auth";

export async function GET() {
  const member = await getCurrentMember();
  if (!member) {
    return NextResponse.json({ error: "Требуется регистрация" }, { status: 401 });
  }

  const vipActive = isVipActive(member);
  const rows = await queryAll<{
    id: number;
    partner_name: string;
    category: string;
    title: string;
    description: string;
    promo_code: string;
    location: string;
    requires_vip: boolean;
  }>(
    `SELECT id, partner_name, category, title, description, promo_code, location, requires_vip
     FROM partner_bonuses
     WHERE is_active = TRUE
     ORDER BY sort_order ASC, id DESC`
  );

  return NextResponse.json({
    vipActive,
    bonuses: rows.map((b) => {
      const locked = b.requires_vip && !vipActive;
      return {
        id: b.id,
        partnerName: b.partner_name,
        category: b.category,
        title: b.title,
        description: b.description,
        location: b.location,
        requiresVip: b.requires_vip,
        locked,
        // Server-side gating: never expose promo code to non-VIP members
        promoCode: locked ? null : b.promo_code,
      };
    }),
  });
}
