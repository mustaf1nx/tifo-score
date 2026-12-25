import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import {
  generateSessionToken,
  getCurrentAdmin,
  hashToken,
} from "@/lib/auth";

/**
 * Generates a one-time 24h password reset link for a member (owner role only).
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "owner") {
    return NextResponse.json({ error: "Только для администратора" }, { status: 403 });
  }

  const { id } = await context.params;
  const userId = Number(id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Некорректный ID участника" }, { status: 400 });
  }

  const user = await queryOne<{ id: number; full_name: string }>(
    `SELECT id, full_name FROM users WHERE id = $1`,
    [userId]
  );
  if (!user) {
    return NextResponse.json({ error: "Участник не найден" }, { status: 404 });
  }

  // Invalidate any previous unused reset tokens for this user
  await query(
    `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
    [userId]
  );

  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  await query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, created_by_admin, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, tokenHash, admin.username, expiresAt]
  );

  return NextResponse.json({
    ok: true,
    resetPath: `/reset/${rawToken}`,
    expiresAt,
    fullName: user.full_name,
  });
}
