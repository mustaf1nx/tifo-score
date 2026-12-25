import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const userId = Number(id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Некорректный ID участника" }, { status: 400 });
  }

  const db = getDb();
  const info = db.prepare(`DELETE FROM users WHERE id = ?`).run(userId);
  if (info.changes === 0) {
    return NextResponse.json({ error: "Участник не найден" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, deletedUserId: userId });
}
