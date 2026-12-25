import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const partnerName = String(body.partnerName ?? "").trim().slice(0, 100);
  const category = String(body.category ?? "Партнёр").trim().slice(0, 60);
  const title = String(body.title ?? "").trim().slice(0, 140);
  const description = String(body.description ?? "").trim().slice(0, 300);
  const promoCode = String(body.promoCode ?? "").trim().slice(0, 60);
  const location = String(body.location ?? "Алматы").trim().slice(0, 100);
  const requiresVip = Boolean(body.requiresVip);

  if (!partnerName || !title) {
    return NextResponse.json({ error: "Укажите партнёра и бонус" }, { status: 400 });
  }

  await query(
    `UPDATE partner_bonuses
     SET partner_name = $1, category = $2, title = $3, description = $4, promo_code = $5, location = $6, requires_vip = $7
     WHERE id = $8`,
    [partnerName, category, title, description, promoCode, location, requiresVip, Number(id)]
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const bonusId = Number(id);
  if (!Number.isInteger(bonusId) || bonusId <= 0) {
    return NextResponse.json({ error: "Некорректный ID" }, { status: 400 });
  }

  await query(`DELETE FROM partner_bonuses WHERE id = $1`, [bonusId]);
  return NextResponse.json({ ok: true });
}
