import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || (admin.role !== "owner" && admin.role !== "scanner")) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const redemptionId = Number(id);
  if (!Number.isInteger(redemptionId) || redemptionId <= 0) {
    return NextResponse.json({ error: "Некорректный ID заявки" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  if (body?.status !== "issued" && body?.status !== "cancelled")
    return NextResponse.json({ error: "Выберите действие" }, { status: 400 });
  const status = body.status;
  const note = String(body.note ?? "")
    .trim()
    .slice(0, 200);
  return runInTransaction(async (client) => {
    const {
      rows: [r],
    } = await client.query("SELECT * FROM gift_redemptions WHERE id=$1 FOR UPDATE", [redemptionId]);
    if (!r) return NextResponse.json({ error: "Заявка не найдена" }, { status: 404 });
    if (r.status === status) return NextResponse.json({ ok: true, status });
    if (r.status !== "requested")
      return NextResponse.json({ error: "Заявка уже обработана" }, { status: 409 });
    if (status === "issued") {
      await client.query(
        "UPDATE gift_redemptions SET status='issued',issued_at=NOW(),issued_by=$1,note=$2 WHERE id=$3",
        [admin.username, note, redemptionId],
      );
    } else {
      const {
        rows: [gift],
      } = await client.query("SELECT title FROM gifts WHERE id=$1 FOR UPDATE", [r.gift_id]);
      if (r.stock_reserved !== false)
        await client.query(
          "UPDATE gifts SET stock_qty=stock_qty+1 WHERE id=$1 AND stock_qty IS NOT NULL",
          [r.gift_id],
        );
      // Legacy requests were based on a threshold and have no debit.
      if (r.charged_coins > 0)
        await client.query(
          "INSERT INTO point_ledger(user_id,type,points,redemption_id,note,created_by) VALUES ($1,'gift_refund',$2,$3,$4,$5)",
          [r.user_id, r.charged_coins, r.id, "Возврат · " + gift.title, admin.username],
        );
      await client.query("UPDATE gift_redemptions SET status='cancelled', cancelled_at=NOW(), cancelled_by=$3, note=$1 WHERE id=$2", [
        note || "Отменено администратором",
        r.id,
        admin.username,
      ]);
    }
    return NextResponse.json({ ok: true, status });
  });
}
