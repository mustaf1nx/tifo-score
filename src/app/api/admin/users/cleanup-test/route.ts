import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/auth";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Нет прав администратора" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const db = getDb();

  if (Array.isArray(body.userIds) && body.userIds.length > 0) {
    const ids = body.userIds
      .map((x: unknown) => Number(x))
      .filter((n: number) => Number.isInteger(n) && n > 0);
    if (ids.length === 0) {
      return NextResponse.json({ deletedCount: 0 });
    }
    const placeholders = ids.map(() => "?").join(",");
    const info = db
      .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
      .run(...ids);
    return NextResponse.json({ ok: true, deletedCount: Number(info.changes) });
  }

  // Delete all users marked as test or whose name contains тест/test (Unicode-safe)
  const allUsers = db
    .prepare(`SELECT id, full_name, is_test FROM users`)
    .all() as Array<{ id: number; full_name: string; is_test: number }>;

  const testIds = allUsers
    .filter((u) => {
      const lower = u.full_name.toLowerCase();
      return u.is_test === 1 || lower.includes("тест") || lower.includes("test");
    })
    .map((u) => u.id);

  if (testIds.length === 0) {
    return NextResponse.json({ ok: true, deletedCount: 0 });
  }

  const placeholders = testIds.map(() => "?").join(",");
  const info = db
    .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
    .run(...testIds);

  return NextResponse.json({ ok: true, deletedCount: Number(info.changes) });
}
