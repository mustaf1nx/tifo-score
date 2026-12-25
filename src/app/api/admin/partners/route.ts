import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const partnerName = String(body.partnerName ?? "").trim().slice(0, 100);
  const category = String(body.category ?? "Партнёр").trim().slice(0, 60);
  const title = String(body.title ?? "").trim().slice(0, 140);
  const description = String(body.description ?? "").trim().slice(0, 300);
  const promoCode = String(body.promoCode ?? "").trim().slice(0, 60);
  const location = String(body.location ?? "Алматы").trim().slice(0, 100);
  const requiresVip = body.requiresVip !== false;

  if (!partnerName || !title) {
    return NextResponse.json(
      { error: "Укажите название партнёра и суть бонуса" },
      { status: 400 }
    );
  }

  const created = await queryOne<{ id: number }>(
    `INSERT INTO partner_bonuses (partner_name, category, title, description, promo_code, location, requires_vip)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [partnerName, category, title, description, promoCode, location, requiresVip]
  );

  return NextResponse.json({ ok: true, id: created!.id }, { status: 201 });
}
