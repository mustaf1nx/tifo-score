import {canManage} from "@/lib/clubAccess";
import { NextResponse } from "next/server";
import { query } from "@/lib/db";


export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await canManage("quiz",Number((await context.params).id)))) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }
  const { id } = await context.params;
  const quizId = Number(id);
  const body = await request.json().catch(() => ({}));
  if (typeof body.isActive === "boolean") {
    await query(`UPDATE quizzes SET is_active = $1 WHERE id = $2`, [
      body.isActive,
      quizId,
    ]);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await canManage("quiz",Number((await context.params).id)))) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }
  const { id } = await context.params;
  await query(`DELETE FROM quizzes WHERE id = $1`, [Number(id)]);
  return NextResponse.json({ ok: true });
}
