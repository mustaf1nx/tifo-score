import { NextResponse } from "next/server";
import { runInTransaction } from "@/lib/db";
import {
  createMemberSession,
  hashToken,
  revokeAllMemberSessions,
} from "@/lib/auth";
import { hashPassword, validatePasswordStrength } from "@/lib/password";
import { getClientIp } from "@/lib/rateLimit";

/**
 * Consumes a one-time password reset token created by an administrator.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const rawToken = String(body.token ?? "").trim();
  const newPassword = String(body.password ?? "");

  if (!rawToken || rawToken.length < 20) {
    return NextResponse.json({ error: "Недействительная ссылка сброса" }, { status: 400 });
  }

  const pwError = validatePasswordStrength(newPassword);
  if (pwError) {
    return NextResponse.json({ error: pwError }, { status: 400 });
  }

  const tokenHash = hashToken(rawToken);
  const newHash = await hashPassword(newPassword);

  try {
    const userId = await runInTransaction(async (client) => {
      const res = await client.query<{ id: number; user_id: number }>(
        `SELECT id, user_id FROM password_reset_tokens
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
         FOR UPDATE`,
        [tokenHash]
      );
      const row = res.rows[0];
      if (!row) throw new Error("INVALID_TOKEN");

      await client.query(`UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1`, [
        row.id,
      ]);
      await client.query(
        `UPDATE users SET password_hash = $1, password_updated_at = NOW() WHERE id = $2`,
        [newHash, row.user_id]
      );
      return row.user_id;
    });

    // Kill all old sessions and log in on this device
    await revokeAllMemberSessions(userId, false);
    await createMemberSession(userId, {
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? "",
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === "INVALID_TOKEN") {
      return NextResponse.json(
        { error: "Ссылка для сброса пароля недействительна или уже использована" },
        { status: 400 }
      );
    }
    console.error("Reset password error:", err);
    return NextResponse.json({ error: "Ошибка сброса пароля" }, { status: 500 });
  }
}
