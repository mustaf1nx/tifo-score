import { NextResponse } from "next/server";
import { query, runInTransaction } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const giftId = Number(id);
  const body = await request.json().catch(() => ({}));

  if (body.action === "restoreLegacyStock") {
    if (!Number.isInteger(body.redemptionId) || !Number.isInteger(body.expectedStock))
      return new Response(null, { status: 400 });
    return runInTransaction(async (client) => {
      const eligible = await client.query(
        "SELECT id FROM gift_redemptions WHERE id=$1 AND gift_id=$2 AND status='cancelled' AND stock_reserved IS NULL AND charged_coins IS NULL FOR UPDATE",
        [body.redemptionId, giftId],
      );
      if (!eligible.rowCount) return new Response(null, { status: 409 });
      const updated = await client.query(
        "UPDATE gifts SET stock_qty=stock_qty+1 WHERE id=$1 AND stock_qty=$2 RETURNING stock_qty",
        [giftId, body.expectedStock],
      );
      if (!updated.rowCount) return new Response(null, { status: 409 });
      await client.query("UPDATE gift_redemptions SET stock_reserved=false WHERE id=$1", [
        body.redemptionId,
      ]);
      return NextResponse.json({ ok: true, stock: updated.rows[0].stock_qty });
    });
  }
  const title = String(body.title ?? "")
    .trim()
    .slice(0, 120);
  const description = String(body.description ?? "")
    .trim()
    .slice(0, 300);
  const pointsRequired = Number(body.pointsRequired);
  const emoji =
    String(body.emoji ?? "🎁")
      .trim()
      .slice(0, 8) || "🎁";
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
    [title, description, pointsRequired, emoji, requiresVip, stockQty, giftId],
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const giftId = Number(id);
  if (!Number.isInteger(giftId) || giftId <= 0) {
    return NextResponse.json({ error: "Некорректный ID" }, { status: 400 });
  }

  return runInTransaction(async (client) => {
    await client.query("SELECT id FROM gifts WHERE id=$1 FOR UPDATE", [giftId]);
    if (
      (
        await client.query(
          "SELECT 1 FROM gift_redemptions WHERE gift_id=$1 AND status='requested' LIMIT 1",
          [giftId],
        )
      ).rowCount
    )
      return NextResponse.json(
        { error: "Сначала выдайте или отмените заявки на этот подарок" },
        { status: 409 },
      );
    await client.query("DELETE FROM gifts WHERE id=$1", [giftId]);
    return NextResponse.json({ ok: true });
  });
}
