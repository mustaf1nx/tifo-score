import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const title = String(body.title ?? "").trim().slice(0, 120);
  const description = String(body.description ?? "").trim().slice(0, 300);
  const pointsRequired = Number(body.pointsRequired);
  const emoji = String(body.emoji ?? "🎁").trim().slice(0, 8) || "🎁";
  const requiresVip = body.requiresVip !== false;
  const stockQty =
    body.stockQty === "" || body.stockQty === null || body.stockQty === undefined
      ? null
      : Math.max(0, Number(body.stockQty));

  if (!title || !Number.isInteger(pointsRequired) || pointsRequired < 0) {
    return NextResponse.json(
      { error: "Укажите название подарка и порог баллов" },
      { status: 400 }
    );
  }

  const created = await queryOne<{ id: number }>(
    `INSERT INTO gifts (title, description, points_required, image_emoji, requires_vip, stock_qty)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [title, description, pointsRequired, emoji, requiresVip, stockQty]
  );

  return NextResponse.json({ ok: true, id: created!.id }, { status: 201 });
}
