import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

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
