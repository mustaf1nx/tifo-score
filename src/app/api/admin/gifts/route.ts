import { NextResponse } from "next/server";
import { creationData, ImageError, setImage } from "@/lib/rewardImages";
import { runInTransaction } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  try {
    const { body, image } = await creationData(request, "gift");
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
    const requiresVip = body.requiresVip !== false;
    const stockQty =
      body.stockQty === "" || body.stockQty === null || body.stockQty === undefined
        ? null
        : Math.max(0, Number(body.stockQty));

    if (!title || !Number.isInteger(pointsRequired) || pointsRequired < 0) {
      return NextResponse.json(
        { error: "Укажите название подарка и цену в Tifo Coins" },
        { status: 400 },
      );
    }

    const id = await runInTransaction(async (db) => {
      const created = await db.query<{ id: number }>(
        `INSERT INTO gifts (title, description, points_required, image_emoji, requires_vip, stock_qty)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
        [title, description, pointsRequired, emoji, requiresVip, stockQty],
      );

      const id = created.rows[0].id;
      if (image) await setImage(db, "gift", id, image);
      return id;
    });
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (e) {
    if (e instanceof ImageError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
