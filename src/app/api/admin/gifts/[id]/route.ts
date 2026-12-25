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
  const giftId = Number(id);
  const body = await request.json().catch(() => ({}));

  const title = String(body.title ?? "").trim().slice(0, 120);
  const description = String(body.description ?? "").trim().slice(0, 300);
  const pointsRequired = Number(body.pointsRequired);
  const emoji = String(body.emoji ?? "🎁").trim().slice(0, 8) || "🎁";
  const requiresVip = Boolean(body.requiresVip);
  const stockQty =
    body.stockQty === "" || body.stockQty === null || body.stockQty === undefined
      ? null
      : Math.max(0, Number(body.stockQty));

  if (!title || !Number.isInteger(pointsRequired) || pointsRequired < 0) {
    return NextResponse.json({ error: "Некорректные данные подарка" }, { status: 400 });
  }

  await query(
    `UPDATE gifts
     SET title = $1, description = $2, points_required = $3, image_emoji = $4, requires_vip = $5, stock_qty = $6
     WHERE id = $7`,
    [title, description, pointsRequired, emoji, requiresVip, stockQty, giftId]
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
  const giftId = Number(id);
  if (!Number.isInteger(giftId) || giftId <= 0) {
    return NextResponse.json({ error: "Некорректный ID" }, { status: 400 });
  }

  await query(`DELETE FROM gifts WHERE id = $1`, [giftId]);
  return NextResponse.json({ ok: true });
}
