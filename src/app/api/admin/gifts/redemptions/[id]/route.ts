import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const redemptionId = Number(id);
  if (!Number.isInteger(redemptionId) || redemptionId <= 0) {
    return NextResponse.json({ error: "Некорректный ID заявки" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const status = body.status === "cancelled" ? "cancelled" : "issued";
  const note = String(body.note ?? "").trim().slice(0, 200);

  if (status === "issued") {
    await query(
      `UPDATE gift_redemptions
       SET status = 'issued', issued_at = NOW(), issued_by = 'admin', note = $1
       WHERE id = $2`,
      [note, redemptionId]
    );
  } else {
    await query(
      `UPDATE gift_redemptions
       SET status = 'cancelled', note = $1
       WHERE id = $2`,
      [note || "Отменено администратором", redemptionId]
    );
  }

  return NextResponse.json({ ok: true, status });
}
