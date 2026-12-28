import { NextResponse } from "next/server";
import { deleteUnusedAccounts } from "@/lib/protectedUsers";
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

  const res = await deleteUnusedAccounts([userId],false);
  if (res.skipped) return NextResponse.json({error:"У участника есть история операций или заявок. Удаление заблокировано."},{status:409});
  if (!res.deletedCount) {
    return NextResponse.json({ error: "Участник не найден" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, deletedUserId: userId });
}
