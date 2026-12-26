import { NextResponse } from "next/server";
import { creationData, ImageError, setImage } from "@/lib/rewardImages";
import { runInTransaction } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  try {
    const { body, image } = await creationData(request, "partner");
    const partnerName = String(body.partnerName ?? "")
      .trim()
      .slice(0, 100);
    const category = String(body.category ?? "Партнёр")
      .trim()
      .slice(0, 60);
    const title = String(body.title ?? "")
      .trim()
      .slice(0, 140);
    const description = String(body.description ?? "")
      .trim()
      .slice(0, 300);
    const promoCode = String(body.promoCode ?? "")
      .trim()
      .slice(0, 60);
    const location = String(body.location ?? "Алматы")
      .trim()
      .slice(0, 100);
    const requiresVip = body.requiresVip !== false;

    if (!partnerName || !title) {
      return NextResponse.json({ error: "Укажите название партнёра и суть бонуса" }, { status: 400 });
    }

    const id = await runInTransaction(async (db) => {
      const created = await db.query<{ id: number }>(
        `INSERT INTO partner_bonuses (partner_name, category, title, description, promo_code, location, requires_vip)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
        [partnerName, category, title, description, promoCode, location, requiresVip],
      );

      const id = created.rows[0].id;
      if (image) await setImage(db, "partner", id, image);
      return id;
    });
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (e) {
    if (e instanceof ImageError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
