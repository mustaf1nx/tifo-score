import { NextResponse } from "next/server";
import { query, queryAll } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));

  if (Array.isArray(body.userIds) && body.userIds.length > 0) {
    const ids = body.userIds
      .map((x: unknown) => Number(x))
      .filter((n: number) => Number.isInteger(n) && n > 0);
    if (ids.length === 0) {
      return NextResponse.json({ deletedCount: 0 });
    }
    const res = await query(`DELETE FROM users WHERE id = ANY($1::int[])`, [ids]);
    return NextResponse.json({ ok: true, deletedCount: res.rowCount ?? 0 });
  }

  const allUsers = await queryAll<{ id: number; full_name: string; is_test: boolean }>(
    `SELECT id, full_name, is_test FROM users`
  );

  const testIds = allUsers
    .filter((u) => {
      const lower = u.full_name.toLowerCase();
      return u.is_test || lower.includes("тест") || lower.includes("test");
    })
    .map((u) => u.id);

  if (testIds.length === 0) {
    return NextResponse.json({ ok: true, deletedCount: 0 });
  }

  const res = await query(`DELETE FROM users WHERE id = ANY($1::int[])`, [testIds]);
  return NextResponse.json({ ok: true, deletedCount: res.rowCount ?? 0 });
}
