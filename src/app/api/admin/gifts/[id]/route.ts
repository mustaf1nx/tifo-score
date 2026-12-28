import { NextResponse } from "next/server";
import { queryOne, runInTransaction } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const giftId = Number(id);
  const body = await request.json().catch(() => ({}));

  if (!Number.isSafeInteger(giftId) || giftId < 1 || giftId > 2147483647 || !body)
    return NextResponse.json({ error: "Проверьте подарок" }, { status: 400 });
  if (body.action === "visibility" && typeof body.active === "boolean") {
    const saved = await queryOne("UPDATE gifts SET is_active=$1,edit_version=edit_version+1 WHERE id=$2 AND edit_version=$3 RETURNING id",[body.active,giftId,body.version]);
    return saved ? NextResponse.json({ok:true}) : NextResponse.json({error:"Обновите список подарков"},{status:409});
  }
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
  const invalid = (error: string) => NextResponse.json({ error }, { status: 400 });
  const max = 2147483647;
  const valid = (n: unknown): n is number =>
    typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max;
  if (!valid(body.version)) return invalid("Обновите список подарков");
  const conflict = () =>
    NextResponse.json(
      { error: "Карточка изменилась. Откройте её заново и проверьте данные." },
      { status: 409 },
    );
  if (body.action === "restock" || body.action === "setLimit") {
    if (!valid(body.quantity) || (body.action === "restock" && body.quantity === 0))
      return invalid("Проверьте количество");
    // Purchases and refunds change stock, but only owner edits advance edit_version.
    const updated = await queryOne<{ stock_qty: number }>(
      `
      UPDATE gifts SET stock_qty=COALESCE(stock_qty,0)+$1,edit_version=edit_version+1
      WHERE id=$2 AND edit_version=$3 AND (stock_qty IS NULL)=$4
        AND COALESCE(stock_qty,0)<=2147483647-$1
      RETURNING stock_qty`,
      [body.quantity, giftId, body.version, body.action === "setLimit"],
    );
    if (!updated) return conflict();
    return NextResponse.json({ ok: true, stock: updated.stock_qty });
  }
  if (
    body.action !== "edit" ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 120 ||
    typeof body.description !== "string" ||
    body.description.length > 300 ||
    typeof body.emoji !== "string" ||
    body.emoji.length > 16 ||
    typeof body.requiresVip !== "boolean" ||
    !valid(body.pointsRequired)
  )
    return invalid("Проверьте название, описание и цену в Tifo Coins");
  const updated = await queryOne(
    `
    UPDATE gifts SET title=$1,description=$2,points_required=$3,image_emoji=$4,requires_vip=$5,edit_version=edit_version+1
    WHERE id=$6 AND edit_version=$7 RETURNING id`,
    [
      body.title.trim(),
      body.description.trim(),
      body.pointsRequired,
      body.emoji.trim() || "🎁",
      body.requiresVip,
      giftId,
      body.version,
    ],
  );
  if (!updated) return conflict();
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
    const history = await client.query("SELECT 1 FROM gift_redemptions WHERE gift_id=$1 LIMIT 1",[giftId]);
    if (history.rowCount) return NextResponse.json({error:"У подарка есть история. Чтобы остановить выдачу, перенесите его в архив."},{status:409});
    await client.query("DELETE FROM gifts WHERE id=$1", [giftId]);
    return NextResponse.json({ ok: true });
  });
}
